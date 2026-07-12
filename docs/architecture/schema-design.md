# Schema Design — LoopX CPA (SaaS local-first)

> Autor: Dara (Data Engineer, AIOX) · Status: **Draft para revisão** · Data: 2026-07-11
> Fontes: `docs/prd.md` (FR-1..19, NFR-1..10), `docs/domain-model.md` (5 entidades), `docs/architecture.md` (§4 dados). [ADR-0002]
> Alvo: **SQLite local = fonte de verdade**; **Postgres/Supabase = espelho de metadados** (RLS por `user_id`).

---

## 1. Princípios do modelo

1. **SQLite é a fonte de verdade** (offline-first, NFR-1). Postgres/Supabase é espelho assíncrono só de **metadados**.
2. **Mídia nunca sobe** (NFR-2). `media_refs` guarda **caminho local**; o binário vive no disco. Por defesa, `media_refs` é **local-only** (não espelhado) — caminhos de filesystem não vazam pra nuvem.
3. **Multi-tenant por `user_id`** (NFR-4). Toda tabela sincronizável carrega `user_id` (denormalizado) → RLS direta, sem joins.
4. **Fase explícita** (FR-14): coluna `phase` + tabela de eventos `phase_events` (histórico, retry idempotente).
5. **Baseline por tabela**: `id` (PK), `created_at`, `updated_at`. Sincronizáveis ganham `dirty` + participam de `sync_state`.
6. **Sanitização como invariante** (NFR-9): Essência só é sincronizável quando `sanitized = 1` e `reviewed_at` preenchido — gate no app + CHECK no banco.
7. **Portabilidade de tipos**: SQLite (`TEXT`/`INTEGER`/`REAL`) ↔ Postgres (`text`/`uuid`/`timestamptz`/`jsonb`). IDs = UUID (texto no SQLite).

---

## 2. Mapa entidade-de-domínio → tabela

| # | Entidade (domain-model) | Tabela | Escopo | Sincroniza? |
|---|---|---|---|---|
| — | Usuário | `users` | nuvem (local guarda o próprio) | espelho |
| 1 | Essência da VSL | `essencias` (+ origem `vsls`) | por `user_id` | **só se sanitizada** |
| 2 | Perfil (Persona) | `profiles` | por `user_id` | sim |
| 3 | Referência visual | coluna em `creatives` | por criativo | sim (URL) |
| 4 | Copy | `copies` | por criativo | sim |
| 5 | Cenas | `cenas` | por criativo | sim |
| — | Criativo (o casamento) | `creatives` | por `user_id` | sim |
| — | Fila / eventos de fase | `queue`, `phase_events` | por `user_id` | sim |
| — | Refs de mídia | `media_refs` | por criativo | **não (local-only)** |
| — | Estado de sync | `sync_state` | local | n/a |

---

## 3. DDL — SQLite local (fonte de verdade)

```sql
PRAGMA foreign_keys = ON;

-- Espelho local do usuário logado (fonte de verdade = nuvem)
CREATE TABLE IF NOT EXISTS users (
  id          TEXT PRIMARY KEY,              -- uuid
  email       TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- (2) PERFIL / PERSONA — alvo da transposição; SEM referência visual aqui (FR-2/FR-3)
CREATE TABLE IF NOT EXISTS profiles (
  id                TEXT PRIMARY KEY,
  user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name              TEXT NOT NULL,           -- nome do perfil = nome do personagem no Flow
  format            TEXT,
  lang              TEXT,
  visual_world      TEXT,                    -- mundo visual da persona
  media_type        TEXT,
  edit_style        TEXT,
  flow_project_id   TEXT,                    -- vínculo com projeto Flow
  flow_character    TEXT,                    -- personagem (referenceEntities do r2v)
  cta_keyword_default TEXT,                  -- palavra-chave do CTA (padrão) FR-8
  dirty             INTEGER NOT NULL DEFAULT 1,
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, name)
);

-- VSL bruta (transcrição) — origem da Essência (FR-4)
CREATE TABLE IF NOT EXISTS vsls (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nicho        TEXT,
  name         TEXT NOT NULL,
  transcript   TEXT,                         -- transcrição local
  dirty        INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- (1) ESSÊNCIA — asset nomeado, SANITIZADO, reusável sem reler a VSL (FR-4/FR-5, NFR-9/NFR-10)
CREATE TABLE IF NOT EXISTS essencias (
  id                  TEXT PRIMARY KEY,
  user_id             TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vsl_id              TEXT REFERENCES vsls(id) ON DELETE SET NULL,
  name                TEXT NOT NULL,          -- nome na Biblioteca de Essências
  publico             TEXT,
  mecanismo_problema  TEXT,
  mecanismo_solucao   TEXT,
  provas              TEXT,                   -- json (provas genéricas)
  objecoes            TEXT,                   -- json
  angulos             TEXT,                   -- json
  sanitized           INTEGER NOT NULL DEFAULT 0,   -- invariante NFR-9
  reviewed_at         TEXT,                   -- revisão humana antes de salvar
  dirty               INTEGER NOT NULL DEFAULT 1,
  created_at          TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, name),
  CHECK (sanitized IN (0,1)),
  -- só é considerada "pronta" (e sincronizável) se sanitizada + revisada
  CHECK (sanitized = 0 OR reviewed_at IS NOT NULL)
);

-- CRIATIVO — o "casamento": Essência + Perfil + Referência visual + Copy aprovada (FR-6)
CREATE TABLE IF NOT EXISTS creatives (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,   -- denorm p/ RLS
  profile_id     TEXT NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  essencia_id    TEXT REFERENCES essencias(id) ON DELETE SET NULL,
  ref_visual_url TEXT,                        -- (3) referência visual: por criativo, pra TRANSPOR
  ep             INTEGER,
  titulo         TEXT,
  cat            TEXT,
  phase          INTEGER NOT NULL DEFAULT 0,  -- 0..7 (FR-14)
  cta_keyword    TEXT,                        -- override do padrão do perfil (FR-8)
  published      INTEGER NOT NULL DEFAULT 0,
  dirty          INTEGER NOT NULL DEFAULT 1,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (phase BETWEEN 0 AND 7),
  CHECK (published IN (0,1))
);

-- (4) COPY — via CopyChief; passa por aprovação (FR-7)
CREATE TABLE IF NOT EXISTS copies (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  creative_id  TEXT NOT NULL REFERENCES creatives(id) ON DELETE CASCADE,
  content      TEXT,
  status       TEXT NOT NULL DEFAULT 'draft', -- draft | approved
  cta_keyword  TEXT,
  dirty        INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (status IN ('draft','approved'))
);

-- (5) CENAS — transposição referência→persona, guiada pela copy; aprovação (FR-9)
CREATE TABLE IF NOT EXISTS cenas (
  id                TEXT PRIMARY KEY,
  user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  creative_id       TEXT NOT NULL REFERENCES creatives(id) ON DELETE CASCADE,
  ordem             INTEGER NOT NULL,
  ref_scene_desc    TEXT,                     -- o que acontece na referência
  transposed_prompt TEXT,                     -- equivalente no mundo da persona (FR-10)
  status            TEXT NOT NULL DEFAULT 'draft', -- draft | approved
  dirty             INTEGER NOT NULL DEFAULT 1,
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (creative_id, ordem),
  CHECK (status IN ('draft','approved'))
);

-- Fila de produção
CREATE TABLE IF NOT EXISTS queue (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  profile_id   TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  ep           INTEGER,
  titulo       TEXT,
  copy         TEXT,
  dirty        INTEGER NOT NULL DEFAULT 1,
  added_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Histórico de fase explícito (retry idempotente, webhook) — FR-14
CREATE TABLE IF NOT EXISTS phase_events (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  creative_id  TEXT NOT NULL REFERENCES creatives(id) ON DELETE CASCADE,
  from_phase   INTEGER,
  to_phase     INTEGER NOT NULL,
  note         TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (to_phase BETWEEN 0 AND 7)
);

-- Refs de mídia — SÓ caminho local, LOCAL-ONLY (não espelhado) — NFR-2
CREATE TABLE IF NOT EXISTS media_refs (
  id           TEXT PRIMARY KEY,
  creative_id  TEXT NOT NULL REFERENCES creatives(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL,                 -- cena | final | audio | thumb
  local_path   TEXT NOT NULL,                 -- caminho no disco do usuário; nunca o binário
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Controle de sync (metadados)
CREATE TABLE IF NOT EXISTS sync_state (
  entity       TEXT NOT NULL,
  id           TEXT NOT NULL,
  updated_at   TEXT NOT NULL,
  dirty        INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (entity, id)
);
```

### 3.1 Índices (por access pattern)

```sql
CREATE INDEX IF NOT EXISTS idx_profiles_user      ON profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_essencias_user     ON essencias(user_id);
CREATE INDEX IF NOT EXISTS idx_vsls_user          ON vsls(user_id);
CREATE INDEX IF NOT EXISTS idx_creatives_user     ON creatives(user_id);
CREATE INDEX IF NOT EXISTS idx_creatives_profile  ON creatives(profile_id);
CREATE INDEX IF NOT EXISTS idx_creatives_essencia ON creatives(essencia_id);
CREATE INDEX IF NOT EXISTS idx_creatives_phase    ON creatives(user_id, phase);   -- board por fase
CREATE INDEX IF NOT EXISTS idx_copies_creative    ON copies(creative_id);
CREATE INDEX IF NOT EXISTS idx_cenas_creative     ON cenas(creative_id);
CREATE INDEX IF NOT EXISTS idx_phase_events_creat ON phase_events(creative_id);
CREATE INDEX IF NOT EXISTS idx_media_refs_creat   ON media_refs(creative_id);
CREATE INDEX IF NOT EXISTS idx_sync_dirty         ON sync_state(dirty);
```

---

## 4. Espelho Postgres/Supabase (metadados) + RLS

> Espelha todas as tabelas **exceto `media_refs`** (local-only) e `sync_state` (controle local).
> Tipos: `text→text`, `INTEGER bool→boolean`, `datetime→timestamptz`, campos json (`provas/objecoes/angulos`) → `jsonb`.

```sql
-- Exemplo: creatives no Postgres (padrão replicado às demais)
CREATE TABLE public.creatives (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id     uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  essencia_id    uuid REFERENCES public.essencias(id) ON DELETE SET NULL,
  ref_visual_url text,
  ep             integer,
  titulo         text,
  cat            text,
  phase          integer NOT NULL DEFAULT 0 CHECK (phase BETWEEN 0 AND 7),
  cta_keyword    text,
  published      boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.creatives ENABLE ROW LEVEL SECURITY;

-- RLS KISS: dono acessa só o que é seu (auth.uid() = user_id)
CREATE POLICY creatives_owner ON public.creatives
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
```

**Padrão RLS aplicado a:** `profiles`, `essencias`, `vsls`, `creatives`, `copies`, `cenas`, `queue`, `phase_events` — todas com `USING/WITH CHECK (auth.uid() = user_id)`.

**Gate de sanitização na nuvem (NFR-9):** o Sync Agent só faz upsert de `essencias` com `sanitized = true`; reforço no banco:

```sql
ALTER TABLE public.essencias
  ADD CONSTRAINT essencia_sanitized_before_sync
  CHECK (sanitized = true AND reviewed_at IS NOT NULL);
```

> Nota: `auth.uid()` retorna NULL sem camada Auth — RLS deve ser validada com casos positivos/negativos (`*test-as-user`).

---

## 5. Sync (last-write-wins) — regra

- Escritas locais marcam `dirty = 1` e atualizam `updated_at`.
- Sync Agent empurra linhas `dirty` → Postgres; resolve conflito por `updated_at` (last-write-wins, NFR — R4).
- **Excluídos do sync:** `media_refs` (local-only), `vsls.transcript` pode ficar local (opcional — só metadado da VSL sobe). Decisão a confirmar com @architect.

---

## 6. Pendências / decisões a fechar antes da migração

1. **`vsls.transcript` sobe ou fica local?** Transcrição pode conter dados proprietários da VSL → sugiro **manter local**, sincronizar só `name/nicho`. (Alinha com NFR-9.)
2. **Assets compartilhados (banco/swipe)** → Supabase Storage: fora da v1 (backlog), sem tabela agora.
3. **Cardinalidade Copy↔Criativo:** modelei 1:N (versões de copy) com `status`. Se o produto quer só 1 copy corrente, adicionar `UNIQUE(creative_id) WHERE status='approved'` (índice parcial no Postgres).
4. **Soft delete** (`deleted_at`) para `creatives`/`essencias` se auditoria for necessária — hoje uso `ON DELETE CASCADE`.

---

## 7. Próximos passos (fluxo AIOX)

1. `*create-rls-policies` — expandir o padrão RLS por tabela (KISS) + testes `*test-as-user`.
2. `*create-migration-plan` — ordenar DDL (users → profiles/vsls → essencias → creatives → copies/cenas/queue/phase_events/media_refs), com snapshot + rollback.
3. Handoff → **@sm** para stories (Épicos 3 Perfil, 4 Essências, 5 Criativo/CopyChief).
```
