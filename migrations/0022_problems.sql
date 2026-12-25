-- The customer can report a problem and follow it. The switch is off for each
-- project until the agency turns it on.
ALTER TABLE projects ADD COLUMN show_problems INTEGER NOT NULL DEFAULT 0
  CHECK (show_problems IN (0, 1));

CREATE TABLE problems (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  state TEXT NOT NULL DEFAULT 'received'
    CHECK (state IN ('received', 'in_progress', 'fixed', 'out_of_scope')),
  reported_on TEXT NOT NULL,
  -- The day and the exact time of the last change of the state.
  state_on TEXT NOT NULL,
  state_at INTEGER NOT NULL
) STRICT;
CREATE INDEX problems_project ON problems (project_id);

-- The report itself, and the comments below it. Names are copies, like in
-- `comments`.
CREATE TABLE problem_messages (
  id TEXT PRIMARY KEY,
  problem_id TEXT NOT NULL REFERENCES problems (id) ON DELETE CASCADE,
  is_report INTEGER NOT NULL CHECK (is_report IN (0, 1)),
  author_role TEXT NOT NULL CHECK (author_role IN ('agency', 'customer')),
  author_name TEXT NOT NULL,
  author_company TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  -- Who gets an email when the problem is fixed.
  user_id TEXT REFERENCES users (id) ON DELETE SET NULL,
  -- The company that wrote it. It stops the project from moving to another one.
  customer_id TEXT REFERENCES customers (id) ON DELETE SET NULL
) STRICT;
CREATE INDEX problem_messages_problem ON problem_messages (problem_id, created_at);
CREATE INDEX problem_messages_user ON problem_messages (user_id);
CREATE UNIQUE INDEX problem_messages_report ON problem_messages (problem_id) WHERE is_report = 1;

ALTER TABLE images ADD COLUMN problem_message_id TEXT
  REFERENCES problem_messages (id) ON DELETE CASCADE;
CREATE INDEX images_problem_message ON images (problem_message_id);
