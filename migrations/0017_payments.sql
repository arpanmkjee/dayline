-- A customer pays a project in full, in parts, or chooses between the two. The
-- agency sets each status by hand. Dayline does not ask the payment provider.
CREATE TABLE payments (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('full', 'part')),
  label TEXT NOT NULL,
  -- As the agency typed it, such as "$1,500". It can be empty.
  amount TEXT NOT NULL,
  url TEXT NOT NULL CHECK (url LIKE 'https://%'),
  status TEXT NOT NULL DEFAULT 'due' CHECK (status IN ('due', 'paid')),
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX payments_project ON payments (project_id);
-- Two links for the full amount could be paid twice.
CREATE UNIQUE INDEX payments_one_full ON payments (project_id) WHERE kind = 'full';

INSERT INTO payments (id, project_id, kind, label, amount, url, status, created_at)
  SELECT lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
      substr(hex(randomblob(2)), 2) || '-8' || substr(hex(randomblob(2)), 2) || '-' ||
      hex(randomblob(6))),
    id, 'full', payment_label, '', payment_url, payment_status, created_at
  FROM projects WHERE payment_url IS NOT NULL;

ALTER TABLE projects DROP COLUMN payment_label;
ALTER TABLE projects DROP COLUMN payment_url;
ALTER TABLE projects DROP COLUMN payment_status;
