-- The types that the agency saved. A type only fills in the form of a new
-- project, so a project never changes when its type changes or goes away.
CREATE TABLE project_types (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  day_count INTEGER,
  email_text INTEGER NOT NULL,
  remind_after INTEGER NOT NULL,
  show_hours INTEGER NOT NULL,
  agreed_hours REAL,
  hours_monthly INTEGER NOT NULL,
  show_problems INTEGER NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;
