-- The issue in Linear that a report became. It has the same id as the problem.
-- Empty when there is none, or when the report did not arrive yet.
ALTER TABLE problems ADD COLUMN issue_url TEXT;
-- The last state of the issue that Dayline read.
ALTER TABLE problems ADD COLUMN issue_seen TEXT;
