-- The language of a customer's pages and emails. Empty means that it is not
-- known yet. The first sign-in then takes it from the browser.
ALTER TABLE users ADD COLUMN language TEXT;

-- With 1, a customer gets one summary each week instead of an email for each
-- update and answer. The time is when the last summary was sent, or when the
-- person chose the summary.
ALTER TABLE users ADD COLUMN weekly_summary INTEGER NOT NULL DEFAULT 0
  CHECK (weekly_summary IN (0, 1));
ALTER TABLE users ADD COLUMN summary_at INTEGER;
