-- Timestamps are Unix seconds. Dates are ISO days, such as 2027-01-06.

CREATE TABLE customers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;

-- A person who can sign in. Agency people have no customer, and customer
-- people always have one, so a missing customer can never grant agency access.
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('agency', 'customer')),
  customer_id TEXT REFERENCES customers (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  created_at INTEGER NOT NULL,
  CHECK ((role = 'agency') = (customer_id IS NULL))
) STRICT;
CREATE INDEX users_customer ON users (customer_id);

CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  summary TEXT NOT NULL,
  start_date TEXT NOT NULL,
  day_count INTEGER NOT NULL CHECK (day_count BETWEEN 1 AND 60),
  created_at INTEGER NOT NULL
) STRICT;

-- The only thing that opens a project to a customer.
CREATE TABLE project_customers (
  project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  PRIMARY KEY (project_id, customer_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX project_customers_customer ON project_customers (customer_id);

-- One row for each code that was asked for. browser_hash ties the code to the
-- browser that asked, so a code is useless anywhere else.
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
