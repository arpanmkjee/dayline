CREATE TABLE updates (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  -- Both are empty for a draft. The day is kept too, because it depends on the
  -- time zone of the agency when the update was published.
  published_at INTEGER,
  published_on TEXT,
  CHECK ((published_at IS NULL) = (published_on IS NULL))
) STRICT;
CREATE INDEX updates_project ON updates (project_id, published_at);

-- The names are copies, so a comment stays readable after its author is removed.
CREATE TABLE comments (
  id TEXT PRIMARY KEY,
  update_id TEXT NOT NULL REFERENCES updates (id) ON DELETE CASCADE,
  author_role TEXT NOT NULL CHECK (author_role IN ('agency', 'customer')),
  author_name TEXT NOT NULL,
  author_company TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX comments_update ON comments (update_id, created_at);

CREATE TABLE features (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('planned', 'in_progress', 'done')),
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX features_project ON features (project_id);

CREATE TABLE milestones (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('commitment', 'key_date')),
  date TEXT NOT NULL
) STRICT;
CREATE INDEX milestones_project ON milestones (project_id, date);

CREATE TABLE links (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('demo', 'document')),
  title TEXT NOT NULL,
  url TEXT NOT NULL CHECK (url LIKE 'https://%'),
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX links_project ON links (project_id);
