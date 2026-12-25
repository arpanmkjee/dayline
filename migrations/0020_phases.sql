-- The parts of a longer project, such as "Design" and "Build", in their order.
-- A project without phases shows one list of features.
CREATE TABLE phases (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  position INTEGER NOT NULL,
  -- The day it should be ready. It can be empty.
  ends_on TEXT
) STRICT;
CREATE INDEX phases_project ON phases (project_id, position);

-- Without its phase, a feature stays in the project.
ALTER TABLE features ADD COLUMN phase_id TEXT REFERENCES phases (id) ON DELETE SET NULL;
CREATE INDEX features_phase ON features (phase_id);
