-- An archived project is closed: people can still read it, but nobody can
-- change it. The people of an archived customer cannot sign in.
ALTER TABLE projects ADD COLUMN archived_on TEXT;
ALTER TABLE customers ADD COLUMN archived_on TEXT;

-- The contents of deleted files, until they are gone from the file storage too.
-- A trigger fills it, so it also works when a whole project is deleted.
CREATE TABLE file_trash (id TEXT PRIMARY KEY) STRICT, WITHOUT ROWID;
CREATE TRIGGER files_deleted AFTER DELETE ON files
BEGIN
  INSERT OR IGNORE INTO file_trash (id) VALUES (OLD.id);
END;
