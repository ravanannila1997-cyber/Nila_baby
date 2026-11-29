-- NILA AI schema (PostgreSQL / Neon). Safe to run more than once.

CREATE TABLE IF NOT EXISTS memories (
  id           BIGSERIAL PRIMARY KEY,
  content      TEXT NOT NULL,
  content_hash TEXT NOT NULL UNIQUE,
  category     TEXT NOT NULL DEFAULT 'general',
  kind         TEXT NOT NULL DEFAULT 'user' CHECK (kind IN ('user','knowledge')),
  verified     BOOLEAN NOT NULL DEFAULT FALSE,
  tags         TEXT[] NOT NULL DEFAULT '{}',
  source       TEXT NOT NULL DEFAULT 'user',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS memories_fts ON memories USING GIN (to_tsvector('simple', content));
CREATE INDEX IF NOT EXISTS memories_category ON memories (category);

CREATE TABLE IF NOT EXISTS tasks (
  id           BIGSERIAL PRIMARY KEY,
  type         TEXT NOT NULL,
  payload      JSONB NOT NULL DEFAULT '{}',
  status       TEXT NOT NULL DEFAULT 'queued'
               CHECK (status IN ('queued','running','done','failed','cancelled','waiting_approval')),
  priority     INT NOT NULL DEFAULT 5,
  attempts     INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 3,
  run_after    TIMESTAMPTZ NOT NULL DEFAULT now(),
  checkpoint   JSONB,
  result       JSONB,
  error        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at   TIMESTAMPTZ,
  finished_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS tasks_queue ON tasks (status, priority, id);

CREATE TABLE IF NOT EXISTS eval_runs (
  id         BIGSERIAL PRIMARY KEY,
  provider   TEXT NOT NULL,
  total      INT NOT NULL,
  passed     INT NOT NULL,
  details    JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
