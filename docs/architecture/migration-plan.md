# Migration Plan — LoopX CPA

> Autor: Dara (Data Engineer, AIOX) · Status: **Draft para revisão** · Data: 2026-07-11
> Base: `schema-design.md` + `rls-policies.md`. Dois alvos: **SQLite local** (fonte de verdade) e **Postgres/Supabase** (espelho + RLS).
> Princípios: idempotência (IF [NOT] EXISTS), reversibilidade (snapshot + rollback), DDL ordenado por dependência.

---

## 1. Ordem de dependência (DDL)

FKs exigem criar o referenciado antes do referente:

```
1. users
2. profiles        (→ users)
3. vsls            (→ users)
4. essencias       (→ users, vsls)
5. creatives       (→ users, profiles, essencias)
6. copies          (→ users, creatives)
7. cenas           (→ users, creatives)
8. queue           (→ users, profiles)
9. phase_events    (→ users, creatives)
10. media_refs      (→ creatives)          [SQLite only]
11. sync_state      (—)                     [SQLite only]
12. índices
13. [Postgres] RLS enable/force + policies + triggers + CHECK sanitização
```

Rollback = **ordem inversa** (drop dependentes primeiro).

---

## 2. Estrutura de arquivos

```
supabase/
├── migrations/
│   ├── 0001_local_sqlite_baseline.sql      # SQLite (aplicado pelo app no boot)
│   ├── 0002_cloud_tables.sql               # Postgres: tabelas espelhadas
│   ├── 0003_cloud_rls_policies.sql         # Postgres: RLS + FORCE + policies
│   ├── 0004_cloud_triggers_checks.sql      # Postgres: same-owner + sanitização
│   └── 0005_cloud_indexes.sql              # Postgres: índices
├── rollback/
│   ├── 0002_down.sql ... 0005_down.sql
└── seed.sql                                 # dados de exemplo (idempotente, dev)
```

- **SQLite (`0001`)**: idempotente por natureza (`CREATE TABLE IF NOT EXISTS`); roda no boot do app, versão trackeada em `PRAGMA user_version`.
- **Postgres (`0002`+)**: aplicado via `supabase db push` / `*apply-migration`.

---

## 3. Sequência de execução (com gates de segurança)

### 3.1 SQLite local
1. `PRAGMA user_version` → se < alvo, aplicar `0001` numa transação.
2. Verificar `foreign_keys = ON`.
3. Bump `PRAGMA user_version`.
> Sem snapshot formal: o arquivo `.db` é copiado (`app.db.bak-{ts}`) antes de qualquer migração destrutiva futura.

### 3.2 Postgres/Supabase
Para cada migração `000X`:
1. **`*snapshot pre-000X`** — `pg_dump` do schema (rollback point).
2. **`*dry-run supabase/migrations/000X.sql`** — valida sem commit.
3. **CodeRabbit** nos arquivos `.sql` (CRITICAL/HIGH bloqueiam) — foco: RLS bypass, SQL injection, ordenação, idempotência.
4. **`*apply-migration ...`** — dentro de transação (`BEGIN/COMMIT`).
5. **`*security-audit rls`** + T1–T8 (`*test-as-user`).
6. **`*smoke-test`** — CRUD por tenant, negativos de RLS.

**Gate:** nenhuma migração avança com CRITICAL aberto ou T1–T8 vermelho.

---

## 4. Idempotência & transações

- Toda tabela: `CREATE TABLE IF NOT EXISTS`.
- Toda policy: `DROP POLICY IF EXISTS` antes de `CREATE POLICY`.
- Toda função/trigger: `CREATE OR REPLACE FUNCTION` + `DROP TRIGGER IF EXISTS`.
- Índices: `CREATE INDEX IF NOT EXISTS`.
- Postgres: cada arquivo envolto em `BEGIN; ... COMMIT;` (atomicidade).
- **Sem operações destrutivas** nesta baseline (nenhum DROP/ALTER de coluna). Migrações futuras que alterem colunas exigem rollback script explícito + snapshot.

---

## 5. Rollback

```sql
-- 0005_down.sql (índices)   → DROP INDEX IF EXISTS ...
-- 0004_down.sql (triggers)  → DROP TRIGGER/FUNCTION IF EXISTS; DROP CONSTRAINT IF EXISTS
-- 0003_down.sql (RLS)       → DROP POLICY IF EXISTS; ALTER TABLE ... DISABLE ROW LEVEL SECURITY
-- 0002_down.sql (tabelas)   → DROP TABLE IF EXISTS em ORDEM INVERSA:
--   phase_events, queue, cenas, copies, creatives, essencias, vsls, profiles, users
```

- Restauração completa: `*rollback pre-000X` (restaura snapshot `pg_dump`).
- SQLite: restaurar `app.db.bak-{ts}`.

---

## 6. Verificação pós-migração (smoke-test)

| Check | Como |
|---|---|
| Todas as tabelas existem | `information_schema.tables` (Postgres) / `sqlite_master` |
| RLS ativa em todas sincronizáveis | `pg_tables.rowsecurity = true` |
| Toda tabela pública tem ≥1 policy | join `pg_policies` |
| FKs presentes | `information_schema.table_constraints` |
| Índices criados | `pg_indexes` |
| Isolamento de tenant | T1–T8 verdes |
| `media_refs` ausente na nuvem | `NOT EXISTS` em `information_schema` |
| CHECK sanitização ativo | INSERT essencia sanitized=false → erro |

---

## 7. Riscos da migração & mitigação

| Risco | Sev | Mitigação |
|---|---|---|
| RLS esquecida numa tabela nova | Alta | Checklist §7 do `rls-policies.md` + `*security-audit rls` obrigatório no gate |
| `auth.uid()` NULL sem Auth configurado | Média | Validar Auth antes; T8 cobre; nega tudo (fail-safe) |
| Caminho de mídia vazando pra nuvem | Alta | `media_refs` fora do espelho (não existe na nuvem) — verificado no smoke-test |
| Ordem de DDL quebra por FK | Média | Ordem §1 + `*verify-order` antes do apply |
| Drift SQLite ↔ Postgres | Média | Fonte única de tipos (este doc); tabela de tipos §4 do schema |
| Migração parcial (falha no meio) | Média | Transação por arquivo; snapshot antes; rollback scripts prontos |

---

## 8. Próximos passos

1. **@devops** materializa os arquivos `supabase/migrations/*.sql` e `rollback/*.sql` a partir deste plano (git push é exclusivo dele).
2. `*apply-migration` seguindo a sequência §3 com gates.
3. Handoff → **@sm**: stories dos Épicos 3 (Perfil), 4 (Essências) e 5 (Criativo/CopyChief) já têm contrato de dados estável.

> **Nota de autoridade:** eu (@data-engineer) desenho e valido o plano; a **criação de branch/PR e o push são do @devops**. `*apply-migration` em produção requer snapshot prévio (`*snapshot`).
