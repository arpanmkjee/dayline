-- A project belongs to one customer at most, and a person can be a member of
-- more than one customer. Everyone signs in again after this migration.

ALTER TABLE projects ADD COLUMN customer_id TEXT REFERENCES customers (id) ON DELETE SET NULL;
CREATE INDEX projects_customer ON projects (customer_id);

-- A project that was open to more than one customer stays with the first one.
UPDATE projects SET customer_id = (
  SELECT customers.id FROM project_customers
  JOIN customers ON customers.id = project_customers.customer_id
  WHERE project_customers.project_id = projects.id
  ORDER BY customers.created_at, customers.id LIMIT 1
);
DROP TABLE project_customers;

-- The company that a comment came from. Empty for the agency. It stops a
-- project with comments from moving to another company.
ALTER TABLE comments ADD COLUMN customer_id TEXT REFERENCES customers (id) ON DELETE SET NULL;
UPDATE comments SET customer_id = (
  SELECT projects.customer_id FROM updates
  JOIN projects ON projects.id = updates.project_id
  WHERE updates.id = comments.update_id
) WHERE author_role = 'customer';

-- These two point to the users table, which is replaced below.
DROP TABLE sessions;
DROP TABLE login_codes;

CREATE TABLE new_users (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('agency', 'customer')),
  name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  created_at INTEGER NOT NULL
) STRICT;
INSERT INTO new_users (id, role, name, email, created_at)
  SELECT id, role, name, email, created_at FROM users;

CREATE TABLE memberships (
  user_id TEXT NOT NULL REFERENCES new_users (id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, customer_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX memberships_customer ON memberships (customer_id);
INSERT INTO memberships (user_id, customer_id, created_at)
  SELECT id, customer_id, created_at FROM users WHERE customer_id IS NOT NULL;

DROP TABLE users;
-- This also changes the reference in memberships.
ALTER TABLE new_users RENAME TO users;

CREATE TABLE login_codes (
  browser_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
) STRICT;
CREATE INDEX login_codes_user ON login_codes (user_id, created_at);
CREATE INDEX login_codes_created ON login_codes (created_at);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX sessions_user ON sessions (user_id);
CREATE INDEX sessions_expiry ON sessions (expires_at);
