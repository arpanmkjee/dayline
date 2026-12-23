-- Made-up data for local work. The dates move with today, so the main project
-- is always on day 14 of 21. This replaces everything in the local database.
DELETE FROM customers;
DELETE FROM projects;

INSERT INTO customers (id, name, created_at) VALUES
  ('00000000-0000-4000-8000-0000000000c1', 'Fern & Fold', unixepoch()),
  ('00000000-0000-4000-8000-0000000000c2', 'Harbor Clinic', unixepoch()),
  ('00000000-0000-4000-8000-0000000000c3', 'Oak Street Books', unixepoch());

INSERT INTO users (id, role, customer_id, name, email, created_at) VALUES
  ('00000000-0000-4000-8000-0000000000a1', 'customer', '00000000-0000-4000-8000-0000000000c1', 'Lina Haddad', 'lina@fernfold.example', unixepoch()),
  ('00000000-0000-4000-8000-0000000000a2', 'customer', '00000000-0000-4000-8000-0000000000c1', 'Jonas Weber', 'jonas@fernfold.example', unixepoch()),
  ('00000000-0000-4000-8000-0000000000a3', 'customer', '00000000-0000-4000-8000-0000000000c2', 'Omar Said', 'omar@harborclinic.example', unixepoch()),
  ('00000000-0000-4000-8000-0000000000a4', 'customer', '00000000-0000-4000-8000-0000000000c3', 'Ellen Park', 'ellen@oakstreet.example', unixepoch());

INSERT INTO projects (id, name, summary, start_date, day_count, created_at) VALUES
  ('00000000-0000-4000-8000-0000000000b1', 'Online shop relaunch', 'A faster shop with a simple checkout, ready for the spring collection.', date('now', '-13 days'), 21, unixepoch()),
  ('00000000-0000-4000-8000-0000000000b2', 'Newsletter signup', 'A signup form and a welcome email for new readers.', date('now', '+14 days'), 10, unixepoch()),
  ('00000000-0000-4000-8000-0000000000b3', 'Appointment booking', 'Patients book, move and cancel their own appointments.', date('now', '-4 days'), 21, unixepoch()),
  ('00000000-0000-4000-8000-0000000000b4', 'Stock dashboard', 'One screen that shows which books to order again.', date('now', '-18 days'), 21, unixepoch());

INSERT INTO project_customers (project_id, customer_id) VALUES
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000c1'),
  ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000c1'),
  ('00000000-0000-4000-8000-0000000000b3', '00000000-0000-4000-8000-0000000000c2'),
  ('00000000-0000-4000-8000-0000000000b4', '00000000-0000-4000-8000-0000000000c3');
