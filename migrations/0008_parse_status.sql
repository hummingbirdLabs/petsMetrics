-- Async PDF parsing status for uploaded manuscript files.
ALTER TABLE manuscript_files ADD COLUMN parse_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE manuscript_files ADD COLUMN parse_error TEXT;
ALTER TABLE manuscript_files ADD COLUMN parsed_at TEXT;
ALTER TABLE manuscript_files ADD COLUMN parse_started_at TEXT;
ALTER TABLE manuscript_files ADD COLUMN parser TEXT;
