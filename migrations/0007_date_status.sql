-- The agency says what happened on a date. Before this, every date in the past
-- counted as done. "planned" with a date in the past means: not confirmed yet.
ALTER TABLE milestones ADD COLUMN status TEXT NOT NULL DEFAULT 'planned'
  CHECK (status IN ('planned', 'done', 'late'));
-- The date that was agreed first. Empty when the date never moved.
ALTER TABLE milestones ADD COLUMN moved_from TEXT;

-- The agency also says when a project is finished. The last day does not.
ALTER TABLE projects ADD COLUMN finished_on TEXT;
