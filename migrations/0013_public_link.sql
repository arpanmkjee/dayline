-- The secret part of the public link of a project. Anyone who has the link can
-- read the project. Without a value, the link is off. Every project starts with
-- one, and the agency can turn it off for each project.
ALTER TABLE projects ADD COLUMN share_token TEXT;
UPDATE projects SET share_token = lower(hex(randomblob(16)));
CREATE UNIQUE INDEX projects_share_token ON projects (share_token);
