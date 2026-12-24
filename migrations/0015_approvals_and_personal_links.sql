-- What an approval asks for, such as a demo or a change of the scope. An
-- approved one never changes, and its name and company are copies.
CREATE TABLE approvals (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  approved_on TEXT,
  approved_by TEXT,
  approved_company TEXT,
  CHECK ((approved_on IS NULL) = (approved_by IS NULL))
) STRICT;
CREATE INDEX approvals_project ON approvals (project_id);

-- A secret that one person gets by email. It works without a sign-in, but only
-- for the one thing in its kind: an answer to one update, or the email settings
-- of that person. It can never approve anything.
CREATE TABLE personal_links (
  token_hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('reply', 'settings')),
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  update_id TEXT REFERENCES updates (id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  CHECK ((kind = 'reply') = (update_id IS NOT NULL))
) STRICT, WITHOUT ROWID;
CREATE INDEX personal_links_expiry ON personal_links (expires_at);
CREATE INDEX personal_links_user ON personal_links (user_id);
CREATE INDEX personal_links_update ON personal_links (update_id);

-- The id of the email that a comment came from. An email that arrives twice
-- gives one comment.
ALTER TABLE comments ADD COLUMN email_id TEXT;
CREATE UNIQUE INDEX comments_email ON comments (email_id);

-- The proof of each approval. It is a complete copy with no link to other
-- tables, so it stays when the project, the customer or the person is deleted.
CREATE TABLE approval_records (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  details TEXT NOT NULL,
  asked_at INTEGER NOT NULL,
  approved_at INTEGER NOT NULL,
  person_name TEXT NOT NULL,
  person_email TEXT NOT NULL,
  company TEXT NOT NULL,
  project_name TEXT NOT NULL
) STRICT;
CREATE INDEX approval_records_time ON approval_records (approved_at);

-- Not even a mistake in the app can change a record or an approved text.
CREATE TRIGGER approval_records_fixed BEFORE UPDATE ON approval_records
BEGIN
  SELECT RAISE(ABORT, 'An approval record never changes.');
END;
CREATE TRIGGER approvals_fixed BEFORE UPDATE ON approvals
WHEN OLD.approved_on IS NOT NULL OR OLD.title <> NEW.title OR OLD.details <> NEW.details
BEGIN
  SELECT RAISE(ABORT, 'An approval never changes.');
END;
