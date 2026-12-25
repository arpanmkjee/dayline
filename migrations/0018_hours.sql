-- For projects that the customer pays by the hour. The switch is off for all
-- others. Without an agreed total, the customer sees only the hours so far.
ALTER TABLE projects ADD COLUMN show_hours INTEGER NOT NULL DEFAULT 0
  CHECK (show_hours IN (0, 1));
ALTER TABLE projects ADD COLUMN agreed_hours REAL CHECK (agreed_hours > 0);
-- With 1, the hours and the agreed total start again each month.
ALTER TABLE projects ADD COLUMN hours_monthly INTEGER NOT NULL DEFAULT 0
  CHECK (hours_monthly IN (0, 1));

-- The time that went into the work of an update. Empty when nobody typed it.
ALTER TABLE updates ADD COLUMN hours REAL CHECK (hours > 0);
