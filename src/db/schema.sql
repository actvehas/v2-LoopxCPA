-- Schema SQLite — fonte de verdade (local-first).
-- Espelha docs/architecture/schema-design.md §3. Idempotente.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id          TEXT PRIMARY KEY,
  email       TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- (2) PERFIL / PERSONA — sem referência visual (é do Criativo)
CREATE TABLE IF NOT EXISTS profiles (
  id                  TEXT PRIMARY KEY,
  user_id             TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name                TEXT NOT NULL,
  format              TEXT,
  lang                TEXT,
  visual_world        TEXT,
  media_type          TEXT,
  edit_style          TEXT,
  flow_project_id     TEXT,
  flow_character      TEXT,
  cta_keyword_default TEXT,
  dirty               INTEGER NOT NULL DEFAULT 1,
  created_at          TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, name)
);

-- VSL bruta (origem da Essência)
CREATE TABLE IF NOT EXISTS vsls (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nicho        TEXT,
  name         TEXT NOT NULL,
  transcript   TEXT,
  dirty        INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- (1) ESSÊNCIA — sanitizada, reusável
CREATE TABLE IF NOT EXISTS essencias (
  id                  TEXT PRIMARY KEY,
  user_id             TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vsl_id              TEXT REFERENCES vsls(id) ON DELETE SET NULL,
  name                TEXT NOT NULL,
  publico             TEXT,
  mecanismo_problema  TEXT,
  mecanismo_solucao   TEXT,
  provas              TEXT,
  objecoes            TEXT,
  angulos             TEXT,
  sanitized           INTEGER NOT NULL DEFAULT 0,
  reviewed_at         TEXT,
  dirty               INTEGER NOT NULL DEFAULT 1,
  created_at          TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, name),
  CHECK (sanitized IN (0,1)),
  CHECK (sanitized = 0 OR reviewed_at IS NOT NULL)
);

-- CRIATIVO — o casamento
CREATE TABLE IF NOT EXISTS creatives (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  profile_id     TEXT NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  essencia_id    TEXT REFERENCES essencias(id) ON DELETE SET NULL,
  ref_visual_url TEXT,
  ep             INTEGER,
  titulo         TEXT,
  cat            TEXT,
  phase          INTEGER NOT NULL DEFAULT 0,
  cta_keyword    TEXT,
  published      INTEGER NOT NULL DEFAULT 0,
  dirty          INTEGER NOT NULL DEFAULT 1,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (phase BETWEEN 0 AND 7),
  CHECK (published IN (0,1))
);

-- (4) COPY
CREATE TABLE IF NOT EXISTS copies (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  creative_id  TEXT NOT NULL REFERENCES creatives(id) ON DELETE CASCADE,
  content      TEXT,
  status       TEXT NOT NULL DEFAULT 'draft',
  cta_keyword  TEXT,
  dirty        INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (status IN ('draft','approved'))
);

-- (5) CENAS
CREATE TABLE IF NOT EXISTS cenas (
  id                TEXT PRIMARY KEY,
  user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  creative_id       TEXT NOT NULL REFERENCES creatives(id) ON DELETE CASCADE,
  ordem             INTEGER NOT NULL,
  ref_scene_desc    TEXT,
  transposed_prompt TEXT,
  status            TEXT NOT NULL DEFAULT 'draft',
  dirty             INTEGER NOT NULL DEFAULT 1,
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (creative_id, ordem),
  CHECK (status IN ('draft','approved'))
);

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

-- Refs de mídia — SÓ caminho local, LOCAL-ONLY (nunca espelhado)
CREATE TABLE IF NOT EXISTS media_refs (
  id           TEXT PRIMARY KEY,
  creative_id  TEXT NOT NULL REFERENCES creatives(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL,
  local_path   TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sync_state (
  entity       TEXT NOT NULL,
  id           TEXT NOT NULL,
  updated_at   TEXT NOT NULL,
  dirty        INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (entity, id)
);

-- Índices (por access pattern)
CREATE INDEX IF NOT EXISTS idx_profiles_user      ON profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_essencias_user     ON essencias(user_id);
CREATE INDEX IF NOT EXISTS idx_vsls_user          ON vsls(user_id);
CREATE INDEX IF NOT EXISTS idx_creatives_user     ON creatives(user_id);
CREATE INDEX IF NOT EXISTS idx_creatives_profile  ON creatives(profile_id);
CREATE INDEX IF NOT EXISTS idx_creatives_essencia ON creatives(essencia_id);
CREATE INDEX IF NOT EXISTS idx_creatives_phase    ON creatives(user_id, phase);
CREATE INDEX IF NOT EXISTS idx_copies_creative    ON copies(creative_id);
CREATE INDEX IF NOT EXISTS idx_cenas_creative     ON cenas(creative_id);
CREATE INDEX IF NOT EXISTS idx_phase_events_creat ON phase_events(creative_id);
CREATE INDEX IF NOT EXISTS idx_media_refs_creat   ON media_refs(creative_id);
CREATE INDEX IF NOT EXISTS idx_sync_dirty         ON sync_state(dirty);
