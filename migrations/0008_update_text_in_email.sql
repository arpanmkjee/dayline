-- With 1, the email about an update contains its text. The text is then outside
-- the sign-in, so the agency turns this on for each project.
ALTER TABLE projects ADD COLUMN email_text INTEGER NOT NULL DEFAULT 0
  CHECK (email_text IN (0, 1));
