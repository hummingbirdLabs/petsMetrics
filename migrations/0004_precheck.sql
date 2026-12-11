-- Manuscript full text and reviewer pre-check runs.

CREATE TABLE IF NOT EXISTS manuscript_text (
  manuscript_id TEXT PRIMARY KEY REFERENCES manuscripts(id),
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  content TEXT NOT NULL,
  char_count INTEGER NOT NULL DEFAULT 0,
  source_type TEXT NOT NULL DEFAULT 'text',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_manuscript_text_tenant ON manuscript_text (tenant_id);

CREATE TABLE IF NOT EXISTS precheck_runs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  manuscript_id TEXT NOT NULL REFERENCES manuscripts(id),
  actor_id TEXT REFERENCES users(id),
  actor_role TEXT,
  focus TEXT NOT NULL DEFAULT 'both',
  mode TEXT NOT NULL,
  model TEXT,
  verdict TEXT,
  summary TEXT,
  signals_json TEXT,
  stats_json TEXT,
  latency_ms INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_precheck_runs_manuscript ON precheck_runs (manuscript_id, created_at);
CREATE INDEX IF NOT EXISTS idx_precheck_runs_tenant ON precheck_runs (tenant_id, created_at);
