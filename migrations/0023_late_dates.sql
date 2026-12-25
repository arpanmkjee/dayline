-- A date that was late stays late in the summary of a finished project, also
-- after the work is done. Marking the date as planned again takes this back.
ALTER TABLE milestones ADD COLUMN was_late INTEGER NOT NULL DEFAULT 0 CHECK (was_late IN (0, 1));
UPDATE milestones SET was_late = 1 WHERE status = 'late';
