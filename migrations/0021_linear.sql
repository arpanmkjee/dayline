-- The address of the Linear project that fills the phases, if any.
ALTER TABLE projects ADD COLUMN linear_project TEXT;
-- When the phases were last filled. Empty when Linear never answered.
ALTER TABLE projects ADD COLUMN source_read_at INTEGER;

-- A phase from another tool, such as a milestone in Linear. The names of these
-- columns say "source", because other tools can fill phases in the same way.
ALTER TABLE phases ADD COLUMN source_id TEXT;
-- The last values from there. A phase with another name or date was changed in
-- Dayline, and keeps it.
ALTER TABLE phases ADD COLUMN source_title TEXT;
ALTER TABLE phases ADD COLUMN source_ends_on TEXT;
ALTER TABLE phases ADD COLUMN source_done INTEGER NOT NULL DEFAULT 0;
ALTER TABLE phases ADD COLUMN source_total INTEGER NOT NULL DEFAULT 0;
ALTER TABLE phases ADD COLUMN source_started INTEGER NOT NULL DEFAULT 0
  CHECK (source_started IN (0, 1));
-- The customer does not see a hidden phase, or the features in it.
ALTER TABLE phases ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1));
CREATE UNIQUE INDEX phases_source ON phases (project_id, source_id) WHERE source_id IS NOT NULL;
