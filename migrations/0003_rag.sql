-- Knowledge-base RAG and agent audit trail.

CREATE TABLE IF NOT EXISTS rag_documents (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  journal_id TEXT REFERENCES journals(id),
  title TEXT NOT NULL,
  source_type TEXT NOT NULL DEFAULT 'text' CHECK (source_type IN ('text', 'markdown', 'pdf', 'url')),
  source_uri TEXT,
  version TEXT,
  status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'ready', 'failed')),
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS rag_chunks (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  document_id TEXT NOT NULL REFERENCES rag_documents(id),
  chunk_index INTEGER NOT NULL,
  section TEXT,
  page_start INTEGER,
  page_end INTEGER,
  content TEXT NOT NULL,
  embedding TEXT,
  embedding_model TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (document_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_rag_documents_tenant ON rag_documents (tenant_id, journal_id, created_at);
CREATE INDEX IF NOT EXISTS idx_rag_chunks_document ON rag_chunks (document_id, chunk_index);
CREATE INDEX IF NOT EXISTS idx_rag_chunks_tenant ON rag_chunks (tenant_id);

CREATE TABLE IF NOT EXISTS agent_runs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  manuscript_id TEXT REFERENCES manuscripts(id),
  actor_id TEXT REFERENCES users(id),
  mode TEXT NOT NULL,
  intent TEXT,
  model TEXT,
  question TEXT NOT NULL,
  answer TEXT,
  suggested_decision TEXT,
  draft_letter TEXT,
  tools_json TEXT,
  citations_json TEXT,
  latency_ms INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_agent_runs_tenant ON agent_runs (tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_agent_runs_manuscript ON agent_runs (manuscript_id, created_at);
