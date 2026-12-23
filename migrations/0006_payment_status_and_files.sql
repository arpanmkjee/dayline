-- The agency sets the status by hand. Dayline does not ask the payment provider.
ALTER TABLE projects ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'due'
  CHECK (payment_status IN ('due', 'paid'));

-- The contents are in the file storage, under the id. A file without a row
-- here cannot be opened by anyone.
CREATE TABLE files (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX files_project ON files (project_id);
