# RLS Policies — LoopX CPA (Supabase / Postgres)

> Autor: Dara (Data Engineer, AIOX) · Status: **Draft para revisão** · Data: 2026-07-11
> Base: `docs/architecture/schema-design.md` · Alvo: espelho de metadados na nuvem.
> Princípio: **KISS** — dono acessa só o que é seu (`auth.uid() = user_id`). Defense-in-depth: RLS + CHECK + FKs.

---

## 1. Escopo

Tabelas espelhadas com RLS **habilitada** (todas por `user_id`):
`profiles`, `essencias`, `vsls`, `creatives`, `copies`, `cenas`, `queue`, `phase_events`.

**Fora de RLS:**
- `media_refs`, `sync_state` — **local-only**, nunca chegam à nuvem (NFR-2).
- `users` — gerida por `auth.users` do Supabase (política de leitura do próprio registro).

**Regra de ouro:** todas as tabelas carregam `user_id` denormalizado → política direta, **sem joins** (performático e à prova de recursão).

---

## 2. Padrão KISS (uma policy `FOR ALL` por tabela)

```sql
-- Template aplicado a cada tabela <t> com coluna user_id
ALTER TABLE public.<t> ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.<t> FORCE ROW LEVEL SECURITY;   -- nem owner do schema burla

CREATE POLICY <t>_owner ON public.<t>
  FOR ALL
  TO authenticated
  USING      (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
```

- `TO authenticated`: nega anon por padrão.
- `USING`: filtra SELECT/UPDATE/DELETE (só linhas do dono).
- `WITH CHECK`: bloqueia INSERT/UPDATE que tente gravar `user_id` de outro.
- `FORCE`: garante RLS mesmo para o dono da tabela (o service role ainda bypassa — usar com cautela no Sync Agent).

---

## 3. Policies por tabela (idempotente)

```sql
-- ============ profiles ============
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS profiles_owner ON public.profiles;
CREATE POLICY profiles_owner ON public.profiles
  FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============ vsls ============
ALTER TABLE public.vsls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vsls FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vsls_owner ON public.vsls;
CREATE POLICY vsls_owner ON public.vsls
  FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============ essencias ============
ALTER TABLE public.essencias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.essencias FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS essencias_owner ON public.essencias;
CREATE POLICY essencias_owner ON public.essencias
  FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============ creatives ============
ALTER TABLE public.creatives ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creatives FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS creatives_owner ON public.creatives;
CREATE POLICY creatives_owner ON public.creatives
  FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============ copies ============
ALTER TABLE public.copies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.copies FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS copies_owner ON public.copies;
CREATE POLICY copies_owner ON public.copies
  FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============ cenas ============
ALTER TABLE public.cenas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cenas FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS cenas_owner ON public.cenas;
CREATE POLICY cenas_owner ON public.cenas
  FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============ queue ============
ALTER TABLE public.queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.queue FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS queue_owner ON public.queue;
CREATE POLICY queue_owner ON public.queue
  FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============ phase_events ============
ALTER TABLE public.phase_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.phase_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS phase_events_owner ON public.phase_events;
CREATE POLICY phase_events_owner ON public.phase_events
  FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
```

---

## 4. Integridade cruzada de tenant (defense-in-depth)

O `WITH CHECK` garante o `user_id` da própria linha, mas **não** garante que uma FK (ex.: `creatives.profile_id`) aponte para um recurso do mesmo dono. Reforço por trigger idempotente:

```sql
CREATE OR REPLACE FUNCTION public.assert_same_owner_creative()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER AS $$
BEGIN
  -- perfil precisa ser do mesmo user
  IF NOT EXISTS (SELECT 1 FROM public.profiles p
                 WHERE p.id = NEW.profile_id AND p.user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'profile_id % não pertence ao user %', NEW.profile_id, NEW.user_id;
  END IF;
  -- essência (se houver) precisa ser do mesmo user
  IF NEW.essencia_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.essencias e
        WHERE e.id = NEW.essencia_id AND e.user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'essencia_id % não pertence ao user %', NEW.essencia_id, NEW.user_id;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_creatives_same_owner ON public.creatives;
CREATE TRIGGER trg_creatives_same_owner
  BEFORE INSERT OR UPDATE ON public.creatives
  FOR EACH ROW EXECUTE FUNCTION public.assert_same_owner_creative();
```

> `copies`/`cenas`/`phase_events` referenciam `creative_id`; como carregam `user_id` próprio e o criativo já é validado, o risco residual é baixo. Adicionar triggers análogos se a auditoria exigir.

---

## 5. Sync Agent e service role

- O Sync Agent usa **service role** (bypassa RLS) — deve **sempre** filtrar por `user_id` no código, nunca confiar só na policy.
- Gate de sanitização reforçado no banco (NFR-9): `essencias` só aceita linha com `sanitized = true AND reviewed_at IS NOT NULL` (CHECK do schema §4).
- `media_refs` **não existe na nuvem** → nenhum caminho de filesystem vaza.

---

## 6. Casos de teste (positivos e negativos) — `*test-as-user`

| # | Cenário | Setup | Esperado |
|---|---|---|---|
| T1 | Dono lê o próprio criativo | `set auth.uid = A`; SELECT creatives do A | ✅ retorna linhas de A |
| T2 | Dono NÃO lê criativo alheio | `set auth.uid = A`; SELECT creatives do B | ✅ 0 linhas |
| T3 | Insert com `user_id` alheio | `set auth.uid = A`; INSERT creative user_id=B | ❌ rejeitado (WITH CHECK) |
| T4 | Update roubando linha | `set auth.uid = A`; UPDATE creative de B | ❌ 0 linhas afetadas |
| T5 | Criativo com perfil de outro dono | `set auth.uid = A`; INSERT creative(user_id=A, profile_id de B) | ❌ trigger `assert_same_owner` |
| T6 | Essência não sanitizada na nuvem | INSERT essencia sanitized=false | ❌ CHECK constraint |
| T7 | Anon acessa qualquer tabela | role `anon`; SELECT profiles | ✅ 0 linhas (TO authenticated) |
| T8 | `auth.uid()` NULL (sem Auth) | sessão sem JWT | ✅ 0 linhas (nega tudo) |

Execução: `*test-as-user {A}` e `*test-as-user {B}` emulando dois tenants; validar T1–T8 antes do deploy.

---

## 7. Checklist de cobertura RLS

- [ ] Toda tabela pública sincronizável tem `ENABLE` + `FORCE` RLS.
- [ ] Toda tabela tem policy `FOR ALL` com `USING` **e** `WITH CHECK`.
- [ ] `media_refs`/`sync_state` confirmadamente **ausentes** da nuvem.
- [ ] Trigger de mesmo-dono em `creatives` ativo.
- [ ] CHECK de sanitização em `essencias` ativo.
- [ ] T1–T8 verdes em `*security-audit rls`.
