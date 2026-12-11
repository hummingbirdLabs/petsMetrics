-- Original manuscript files live in R2; D1 stores metadata and text object keys.
CREATE TABLE IF NOT EXISTS manuscript_files (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  manuscript_id TEXT NOT NULL REFERENCES manuscripts(id),
  kind TEXT NOT NULL DEFAULT 'manuscript' CHECK (kind IN ('manuscript', 'supplementary')),
  file_name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  storage_key TEXT NOT NULL,
  text_key TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  uploaded_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (manuscript_id, version, kind)
);

CREATE INDEX IF NOT EXISTS idx_manuscript_files_manuscript ON manuscript_files (manuscript_id, version);
CREATE INDEX IF NOT EXISTS idx_manuscript_files_tenant ON manuscript_files (tenant_id);
