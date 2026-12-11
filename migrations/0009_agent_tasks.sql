CREATE TABLE IF NOT EXISTS agent_tasks (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  manuscript_id TEXT REFERENCES manuscripts(id),
  actor_id TEXT NOT NULL REFERENCES users(id),
  actor_role TEXT NOT NULL,
  task_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  provider TEXT,
  model TEXT,
  input_json TEXT,
  deliverable_json TEXT,
  citations_json TEXT,
  tool_trace_json TEXT,
  usage_json TEXT,
  latency_ms INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_agent_tasks_tenant
  ON agent_tasks (tenant_id, manuscript_id, created_at);

CREATE INDEX IF NOT EXISTS idx_agent_tasks_actor
  ON agent_tasks (actor_id, created_at);
