-- What the agency needs from the customer, such as a logo or an approval.
CREATE TABLE requests (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  -- The day it is needed. It can be empty.
  needed_by TEXT,
  created_at INTEGER NOT NULL,
  received_on TEXT
) STRICT;
CREATE INDEX requests_project ON requests (project_id);

-- The agency gets an email after this many days without an update. 0 is never.
ALTER TABLE projects ADD COLUMN remind_after INTEGER NOT NULL DEFAULT 3
  CHECK (remind_after BETWEEN 0 AND 30);
ALTER TABLE projects ADD COLUMN reminded_on TEXT;

-- What the app remembers about itself, such as its own address.
CREATE TABLE settings (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL
) STRICT, WITHOUT ROWID;
