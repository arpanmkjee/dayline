-- People who work for the agency, without the owner. They have the role
-- "agency", but without a row here (or the address of the owner) that role
-- gives no access.
CREATE TABLE team_members (
  user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
) STRICT, WITHOUT ROWID;

-- The only thing that opens a project to a team member.
CREATE TABLE project_team (
  project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES team_members (user_id) ON DELETE CASCADE,
  PRIMARY KEY (project_id, user_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX project_team_user ON project_team (user_id);

-- A copy, like the names in comments. Empty for updates from before the team.
ALTER TABLE updates ADD COLUMN author_name TEXT NOT NULL DEFAULT '';
