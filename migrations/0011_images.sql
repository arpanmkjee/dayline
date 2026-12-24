-- Pictures in updates and comments. The contents are in the file storage, under
-- the id. A new picture belongs to no message until its author sends the message.
CREATE TABLE images (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  update_id TEXT REFERENCES updates (id) ON DELETE CASCADE,
  comment_id TEXT REFERENCES comments (id) ON DELETE CASCADE,
  uploaded_by TEXT REFERENCES users (id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('image/png', 'image/jpeg', 'image/gif', 'image/webp')),
  created_at INTEGER NOT NULL,
  CHECK (update_id IS NULL OR comment_id IS NULL)
) STRICT;
CREATE INDEX images_project ON images (project_id);
CREATE INDEX images_update ON images (update_id);
CREATE INDEX images_comment ON images (comment_id);
CREATE INDEX images_uploader ON images (uploaded_by, created_at);

CREATE TRIGGER images_deleted AFTER DELETE ON images
BEGIN
  INSERT OR IGNORE INTO file_trash (id) VALUES (OLD.id);
END;
