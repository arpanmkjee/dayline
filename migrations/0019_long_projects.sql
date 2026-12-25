-- A project can now be longer than 60 days, or have no end date. A new column
-- takes the place of the old one, because SQLite cannot change a check, and
-- because replacing the whole table would delete everything that points to it.
ALTER TABLE projects ADD COLUMN new_day_count INTEGER CHECK (new_day_count BETWEEN 1 AND 730);
UPDATE projects SET new_day_count = day_count;
ALTER TABLE projects DROP COLUMN day_count;
-- Empty for a project without an end date.
ALTER TABLE projects RENAME COLUMN new_day_count TO day_count;
