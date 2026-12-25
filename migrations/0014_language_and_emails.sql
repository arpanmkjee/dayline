-- The language of a customer's pages and emails. Empty means that it is not
-- known yet. The first sign-in then takes it from the browser.
ALTER TABLE users ADD COLUMN language TEXT;

-- What a customer gets an email about: new updates, answers to comments, what
-- the agency needs from them, and one summary each week.
ALTER TABLE users ADD COLUMN email_updates INTEGER NOT NULL DEFAULT 1
  CHECK (email_updates IN (0, 1));
ALTER TABLE users ADD COLUMN email_answers INTEGER NOT NULL DEFAULT 1
  CHECK (email_answers IN (0, 1));
ALTER TABLE users ADD COLUMN email_needs INTEGER NOT NULL DEFAULT 1
  CHECK (email_needs IN (0, 1));
ALTER TABLE users ADD COLUMN email_weekly INTEGER NOT NULL DEFAULT 0
  CHECK (email_weekly IN (0, 1));

-- When the last summary was sent, or when the person chose the summary.
ALTER TABLE users ADD COLUMN summary_at INTEGER;
