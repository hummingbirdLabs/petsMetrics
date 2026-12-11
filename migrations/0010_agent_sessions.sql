CREATE TABLE IF NOT EXISTS agent_sessions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  actor_role TEXT NOT NULL,
  manuscript_id TEXT REFERENCES manuscripts(id),
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'running', 'failed')),
  metadata_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_agent_sessions_user
  ON agent_sessions (tenant_id, user_id, updated_at);

CREATE INDEX IF NOT EXISTS idx_agent_sessions_manuscript
  ON agent_sessions (manuscript_id, updated_at);

CREATE TABLE IF NOT EXISTS agent_messages (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES agent_sessions(id),
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL DEFAULT '',
  tool_calls_json TEXT,
  tool_results_json TEXT,
  model TEXT,
  provider TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_agent_messages_session
  ON agent_messages (session_id, created_at);

ALTER TABLE agent_tasks ADD COLUMN session_id TEXT;
ALTER TABLE agent_tasks ADD COLUMN message_id TEXT;
