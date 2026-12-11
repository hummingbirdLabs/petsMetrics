-- Future Vertex publishing platform: core schema
PRAGMA foreign_keys = ON;

CREATE TABLE tenants (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  tagline TEXT,
  accent TEXT NOT NULL DEFAULT '#c9a227',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE journals (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  field TEXT NOT NULL,
  issn TEXT,
  code_prefix TEXT NOT NULL DEFAULT 'MS',
  description TEXT,
  frequency TEXT,
  open_access INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (tenant_id, slug)
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  title TEXT,
  affiliation TEXT,
  password_hash TEXT NOT NULL,
  platform_admin INTEGER NOT NULL DEFAULT 0,
  locale TEXT NOT NULL DEFAULT 'zh',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE memberships (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  journal_id TEXT REFERENCES journals(id),
  role TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'author', 'reviewer')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, tenant_id, journal_id, role)
);

CREATE TABLE reviewer_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  expertise TEXT NOT NULL,
  recent_topics TEXT,
  embedding TEXT,
  embedding_model TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE manuscripts (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  journal_id TEXT NOT NULL REFERENCES journals(id),
  author_id TEXT NOT NULL REFERENCES users(id),
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  abstract TEXT NOT NULL,
  keywords TEXT NOT NULL DEFAULT '',
  article_type TEXT NOT NULL DEFAULT 'research' CHECK (article_type IN ('research', 'review', 'letter', 'data')),
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('draft', 'submitted', 'under_review', 'reviews_complete', 'revision_requested', 'accepted', 'rejected', 'published')),
  cover_letter TEXT,
  doi TEXT,
  volume TEXT,
  issue TEXT,
  pages TEXT,
  submitted_at TEXT,
  decided_at TEXT,
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE reviews (
  id TEXT PRIMARY KEY,
  manuscript_id TEXT NOT NULL REFERENCES manuscripts(id),
  reviewer_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'accepted', 'declined', 'completed')),
  recommendation TEXT CHECK (recommendation IN ('accept', 'minor_revision', 'major_revision', 'reject')),
  comments TEXT,
  confidential_note TEXT,
  due_date TEXT,
  invited_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT
);

CREATE TABLE decisions (
  id TEXT PRIMARY KEY,
  manuscript_id TEXT NOT NULL REFERENCES manuscripts(id),
  editor_id TEXT NOT NULL REFERENCES users(id),
  decision TEXT NOT NULL CHECK (decision IN ('accept', 'minor_revision', 'major_revision', 'reject')),
  letter TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE activities (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  manuscript_id TEXT REFERENCES manuscripts(id),
  actor_id TEXT REFERENCES users(id),
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_manuscripts_tenant ON manuscripts (tenant_id, journal_id, status, updated_at);
CREATE INDEX idx_manuscripts_author ON manuscripts (author_id);
CREATE INDEX idx_reviews_manuscript ON reviews (manuscript_id);
CREATE INDEX idx_reviews_reviewer ON reviews (reviewer_id);
CREATE INDEX idx_activities_tenant ON activities (tenant_id, created_at);
