-- What a person at the customer says after the project. Each person is asked
-- once, so a row without words means "No, thank you" or "deleted". It belongs to
-- the project, because that page is where the person can take it back.
CREATE TABLE testimonials (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users (id) ON DELETE SET NULL,
  -- Copies, like in `comments`.
  person_name TEXT NOT NULL,
  company TEXT NOT NULL,
  words TEXT,
  -- A part of the words that the agency wants to use, until the person answers.
  proposal TEXT,
  -- The shorter text that the person approved.
  short TEXT,
  permission TEXT NOT NULL CHECK (permission IN ('full', 'first', 'private')),
  permission_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (project_id, user_id),
  CHECK (words IS NOT NULL OR (proposal IS NULL AND short IS NULL AND permission = 'private'))
) STRICT;
CREATE INDEX testimonials_user ON testimonials (user_id);
