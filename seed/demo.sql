-- Demo data. The dates move with today, so the main project is always on day 14
-- of 21. All ids start with 00000000-0000-4000-8000-, which `clear-demo.sql` uses.
-- No email can arrive at the addresses.
INSERT INTO customers (id, name, created_at) VALUES
  ('00000000-0000-4000-8000-0000000000c1', 'Fern & Fold', unixepoch()),
  ('00000000-0000-4000-8000-0000000000c2', 'Harbor Clinic', unixepoch()),
  ('00000000-0000-4000-8000-0000000000c3', 'Oak Street Books', unixepoch());

INSERT INTO users (id, role, name, email, created_at) VALUES
  ('00000000-0000-4000-8000-0000000000a1', 'customer', 'Lina Haddad', 'lina@fernfold.example', unixepoch()),
  ('00000000-0000-4000-8000-0000000000a2', 'customer', 'Jonas Weber', 'jonas@fernfold.example', unixepoch()),
  ('00000000-0000-4000-8000-0000000000a3', 'customer', 'Omar Said', 'omar@harborclinic.example', unixepoch()),
  ('00000000-0000-4000-8000-0000000000a4', 'customer', 'Ellen Park', 'ellen@oakstreet.example', unixepoch());

-- Sam is in the team of the agency.
INSERT INTO users (id, role, name, email, created_at) VALUES
  ('00000000-0000-4000-8000-0000000000a5', 'agency', 'Sam Lee', 'sam@northlight.example', unixepoch());
INSERT INTO team_members (user_id, created_at) VALUES
  ('00000000-0000-4000-8000-0000000000a5', unixepoch());

-- Jonas works for two companies.
INSERT INTO memberships (user_id, customer_id, created_at) VALUES
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000c1', unixepoch()),
  ('00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-0000000000c1', unixepoch()),
  ('00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-0000000000c3', unixepoch()),
  ('00000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-0000000000c2', unixepoch()),
  ('00000000-0000-4000-8000-0000000000a4', '00000000-0000-4000-8000-0000000000c3', unixepoch());

INSERT INTO projects (id, name, summary, start_date, day_count, customer_id, created_at) VALUES
  ('00000000-0000-4000-8000-0000000000b1', 'Online shop relaunch', 'A faster shop with a simple checkout, ready for the spring collection.', date('now', '-13 days'), 21, '00000000-0000-4000-8000-0000000000c1', unixepoch()),
  ('00000000-0000-4000-8000-0000000000b2', 'Newsletter signup', 'A signup form and a welcome email for new readers.', date('now', '+14 days'), 10, '00000000-0000-4000-8000-0000000000c1', unixepoch()),
  ('00000000-0000-4000-8000-0000000000b3', 'Appointment booking', 'Patients book, move and cancel their own appointments.', date('now', '-4 days'), 21, '00000000-0000-4000-8000-0000000000c2', unixepoch()),
  ('00000000-0000-4000-8000-0000000000b4', 'Stock dashboard', 'One screen that shows which books to order again.', date('now', '-18 days'), 21, '00000000-0000-4000-8000-0000000000c3', unixepoch());

UPDATE projects SET share_token = lower(hex(randomblob(16)))
  WHERE id LIKE '00000000-0000-4000-8000-%';

-- Harbor Clinic pays by the hour.
UPDATE projects SET show_hours = 1, agreed_hours = 20
  WHERE id = '00000000-0000-4000-8000-0000000000b3';

-- Monthly support without an end date.
INSERT INTO projects (id, name, summary, start_date, day_count, customer_id, created_at, share_token, show_hours, agreed_hours, hours_monthly) VALUES
  ('00000000-0000-4000-8000-0000000000b5', 'Website care', 'Ten hours each month for updates, backups and small changes.', date('now', '-200 days'), NULL, '00000000-0000-4000-8000-0000000000c2', unixepoch(), lower(hex(randomblob(16))), 1, 10, 1);

-- Fern & Fold can report problems.
UPDATE projects SET show_problems = 1 WHERE id = '00000000-0000-4000-8000-0000000000b1';
INSERT INTO problems (id, project_id, state, reported_on, state_on, state_at) VALUES
  ('00000000-0000-4000-8000-000000001070', '00000000-0000-4000-8000-0000000000b1', 'fixed', date('now', '-6 days'), date('now', '-5 days'), unixepoch('now', '-5 days')),
  ('00000000-0000-4000-8000-000000001071', '00000000-0000-4000-8000-0000000000b1', 'out_of_scope', date('now', '-4 days'), date('now', '-4 days'), unixepoch('now', '-4 days')),
  ('00000000-0000-4000-8000-000000001072', '00000000-0000-4000-8000-0000000000b1', 'in_progress', date('now', '-2 days'), date('now', '-1 days'), unixepoch('now', '-1 days')),
  ('00000000-0000-4000-8000-000000001073', '00000000-0000-4000-8000-0000000000b1', 'received', date('now'), date('now'), unixepoch());
INSERT INTO problem_messages (id, problem_id, is_report, author_role, author_name, author_company, body, created_at, user_id, customer_id) VALUES
  ('00000000-0000-4000-8000-000000001074', '00000000-0000-4000-8000-000000001070', 1, 'customer', 'Lina Haddad', 'Fern & Fold', 'The menu covers the logo on my phone.', unixepoch('now', '-6 days'), '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000c1'),
  ('00000000-0000-4000-8000-000000001075', '00000000-0000-4000-8000-000000001071', 1, 'customer', 'Jonas Weber', 'Fern & Fold', 'Customers cannot pay with a voucher.', unixepoch('now', '-4 days'), '00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-0000000000c1'),
  ('00000000-0000-4000-8000-000000001076', '00000000-0000-4000-8000-000000001071', 0, 'agency', 'Maya Rao', 'Northlight Studio', 'Vouchers are not part of this project. I can add them after the launch, and I will send you a price.', unixepoch('now', '-4 days'), NULL, NULL),
  ('00000000-0000-4000-8000-000000001077', '00000000-0000-4000-8000-000000001072', 1, 'customer', 'Lina Haddad', 'Fern & Fold', 'The cart is empty when I load the page again.' || char(10) || 'I use Safari on an iPhone.', unixepoch('now', '-2 days'), '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000c1'),
  ('00000000-0000-4000-8000-000000001078', '00000000-0000-4000-8000-000000001072', 0, 'agency', 'Sam Lee', 'Northlight Studio', 'Thank you, I can see it too. It will work in the next demo.', unixepoch('now', '-1 days'), NULL, NULL),
  ('00000000-0000-4000-8000-000000001079', '00000000-0000-4000-8000-000000001073', 1, 'customer', 'Lina Haddad', 'Fern & Fold', 'The search does not find "teapot".', unixepoch(), '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000c1');

-- A long project with phases.
INSERT INTO projects (id, name, summary, start_date, day_count, customer_id, created_at, share_token) VALUES
  ('00000000-0000-4000-8000-0000000000b6', 'Patient portal', 'Patients see their visits, results and letters in one place.', date('now', '-50 days'), 120, '00000000-0000-4000-8000-0000000000c2', unixepoch(), lower(hex(randomblob(16))));
INSERT INTO phases (id, project_id, title, position, ends_on) VALUES
  ('00000000-0000-4000-8000-000000001070', '00000000-0000-4000-8000-0000000000b6', 'Design', 1, date('now', '-25 days')),
  ('00000000-0000-4000-8000-000000001071', '00000000-0000-4000-8000-0000000000b6', 'Build', 2, date('now', '+25 days')),
  ('00000000-0000-4000-8000-000000001072', '00000000-0000-4000-8000-0000000000b6', 'Test with patients', 3, date('now', '+50 days')),
  ('00000000-0000-4000-8000-000000001073', '00000000-0000-4000-8000-0000000000b6', 'Launch', 4, date('now', '+69 days'));
INSERT INTO features (id, project_id, title, status, created_at, phase_id) VALUES
  ('00000000-0000-4000-8000-000000001074', '00000000-0000-4000-8000-0000000000b6', 'Screens for patients', 'done', unixepoch(), '00000000-0000-4000-8000-000000001070'),
  ('00000000-0000-4000-8000-000000001075', '00000000-0000-4000-8000-0000000000b6', 'Screens for the clinic', 'done', unixepoch(), '00000000-0000-4000-8000-000000001070'),
  ('00000000-0000-4000-8000-000000001076', '00000000-0000-4000-8000-0000000000b6', 'Sign-in for patients', 'done', unixepoch(), '00000000-0000-4000-8000-000000001071'),
  ('00000000-0000-4000-8000-000000001077', '00000000-0000-4000-8000-0000000000b6', 'List of visits', 'done', unixepoch(), '00000000-0000-4000-8000-000000001071'),
  ('00000000-0000-4000-8000-000000001078', '00000000-0000-4000-8000-0000000000b6', 'Test results', 'in_progress', unixepoch(), '00000000-0000-4000-8000-000000001071'),
  ('00000000-0000-4000-8000-000000001079', '00000000-0000-4000-8000-0000000000b6', 'Letters as PDF', 'planned', unixepoch(), '00000000-0000-4000-8000-000000001071'),
  ('00000000-0000-4000-8000-000000001080', '00000000-0000-4000-8000-0000000000b6', 'Appointment requests', 'planned', unixepoch(), '00000000-0000-4000-8000-000000001071'),
  ('00000000-0000-4000-8000-000000001081', '00000000-0000-4000-8000-0000000000b6', 'Trial with 20 patients', 'planned', unixepoch(), '00000000-0000-4000-8000-000000001072'),
  ('00000000-0000-4000-8000-000000001082', '00000000-0000-4000-8000-0000000000b6', 'Changes after the trial', 'planned', unixepoch(), '00000000-0000-4000-8000-000000001072'),
  ('00000000-0000-4000-8000-000000001083', '00000000-0000-4000-8000-0000000000b6', 'Move the patient data', 'planned', unixepoch(), '00000000-0000-4000-8000-000000001073');
INSERT INTO updates (id, project_id, title, body, created_at, published_at, published_on) VALUES
  ('00000000-0000-4000-8000-000000001084', '00000000-0000-4000-8000-0000000000b6', 'Patients can see their visits', 'The list shows past and coming visits. Test results are next.', unixepoch('now', '-2 days'), unixepoch('now', '-2 days'), date('now', '-2 days'));

-- A finished project, with one date that moved.
INSERT INTO projects (id, name, summary, start_date, day_count, finished_on, customer_id, created_at, share_token) VALUES
  ('00000000-0000-4000-8000-0000000000b7', 'Gift card page', 'Customers buy a gift card and send it by email.', date('now', '-40 days'), 21, date('now', '-21 days'), '00000000-0000-4000-8000-0000000000c1', unixepoch(), lower(hex(randomblob(16))));

INSERT INTO project_team (project_id, user_id) VALUES
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000a5'),
  ('00000000-0000-4000-8000-0000000000b3', '00000000-0000-4000-8000-0000000000a5');

INSERT INTO updates (id, project_id, title, body, created_at, published_at, published_on) VALUES
  ('00000000-0000-4000-8000-000000001001', '00000000-0000-4000-8000-0000000000b1', 'Checkout works from cart to receipt', 'You can now place a test order from start to finish. Card payments and the receipt page both work.' || char(10) || char(10) || '**What comes next**' || char(10) || '- Finish the order emails' || char(10) || '- Check the shop on older phones', unixepoch('now', '+0 days'), unixepoch('now', '+0 days'), date('now', '+0 days')),
  ('00000000-0000-4000-8000-000000001004', '00000000-0000-4000-8000-0000000000b1', 'Product pages and search are ready', 'All 48 products have their new pages. Search finds products by name, color and size.', unixepoch('now', '-4 days'), unixepoch('now', '-4 days'), date('now', '-4 days')),
  ('00000000-0000-4000-8000-000000001005', '00000000-0000-4000-8000-0000000000b1', 'First demo is online', 'The demo link is on this page. Please look at the home page and tell me what you think of the photo sizes.', unixepoch('now', '-7 days'), unixepoch('now', '-7 days'), date('now', '-7 days')),
  ('00000000-0000-4000-8000-000000001007', '00000000-0000-4000-8000-0000000000b1', 'Order emails are ready', 'Customers now get an email when they order and when you ship.' || char(10) || 'Please send me the final logo for the email header.', unixepoch(), NULL, NULL),
  ('00000000-0000-4000-8000-000000001008', '00000000-0000-4000-8000-0000000000b3', 'The calendar shows free times', 'The calendar now reads the clinic opening hours.', unixepoch('now', '-1 days'), unixepoch('now', '-1 days'), date('now', '-1 days')),
  ('00000000-0000-4000-8000-000000001060', '00000000-0000-4000-8000-0000000000b3', 'The booking form is agreed', 'We agreed which questions patients answer when they book.', unixepoch('now', '-3 days'), unixepoch('now', '-3 days'), date('now', '-3 days')),
  ('00000000-0000-4000-8000-000000001009', '00000000-0000-4000-8000-0000000000b4', 'Low stock alerts are on', 'You get an alert when fewer than three copies remain.', unixepoch('now', '-1 days'), unixepoch('now', '-1 days'), date('now', '-1 days'));

INSERT INTO updates (id, project_id, title, body, created_at, published_at, published_on) VALUES
  ('00000000-0000-4000-8000-000000001061', '00000000-0000-4000-8000-0000000000b5', 'The contact page has a map', 'Patients now see the way to the clinic on a map.', unixepoch('now', '-0 days'), unixepoch('now', '-0 days'), date('now', '-0 days')),
  ('00000000-0000-4000-8000-000000001062', '00000000-0000-4000-8000-0000000000b5', 'Backups run each night', 'The website is saved each night, and one copy stays for 30 days.', unixepoch('now', '-32 days'), unixepoch('now', '-32 days'), date('now', '-32 days'));

INSERT INTO updates (id, project_id, title, body, created_at, published_at, published_on) VALUES
  ('00000000-0000-4000-8000-000000002070', '00000000-0000-4000-8000-0000000000b7', 'Gift cards are live', 'Your customers can buy a gift card now. The first two are sold.', unixepoch('now', '-21 days'), unixepoch('now', '-21 days'), date('now', '-21 days')),
  ('00000000-0000-4000-8000-000000002071', '00000000-0000-4000-8000-0000000000b7', 'You can send a test card', 'Write your own address, and the card arrives in a minute.', unixepoch('now', '-28 days'), unixepoch('now', '-28 days'), date('now', '-28 days')),
  ('00000000-0000-4000-8000-000000002072', '00000000-0000-4000-8000-0000000000b7', 'The design of the card is ready', 'It uses the green of your shop.', unixepoch('now', '-35 days'), unixepoch('now', '-35 days'), date('now', '-35 days'));

UPDATE updates SET author_name = 'Maya Rao' WHERE id LIKE '00000000-0000-4000-8000-%';
UPDATE updates SET hours = 4.5 WHERE id = '00000000-0000-4000-8000-000000001060';
UPDATE updates SET hours = 2 WHERE id = '00000000-0000-4000-8000-000000001061';
UPDATE updates SET hours = 6 WHERE id = '00000000-0000-4000-8000-000000001062';
UPDATE updates SET hours = 7.5 WHERE id = '00000000-0000-4000-8000-000000001008';

INSERT INTO comments (id, update_id, author_role, author_name, author_company, body, created_at, customer_id) VALUES
  ('00000000-0000-4000-8000-000000001002', '00000000-0000-4000-8000-000000001001', 'customer', 'Lina Haddad', 'Fern & Fold', 'This looks great. Can customers add a gift note?', unixepoch('now', '+0 days'), '00000000-0000-4000-8000-0000000000c1'),
  ('00000000-0000-4000-8000-000000001003', '00000000-0000-4000-8000-000000001001', 'agency', 'Maya Rao', 'Northlight Studio', 'Yes. I added gift notes to the feature list, and they fit before launch.', unixepoch('now', '+0 days'), NULL),
  ('00000000-0000-4000-8000-000000001006', '00000000-0000-4000-8000-000000001005', 'customer', 'Lina Haddad', 'Fern & Fold', 'The photos look right to us.', unixepoch('now', '-7 days'), '00000000-0000-4000-8000-0000000000c1');

INSERT INTO features (id, project_id, title, status, created_at) VALUES
  ('00000000-0000-4000-8000-000000001010', '00000000-0000-4000-8000-0000000000b1', 'Product pages', 'done', unixepoch()),
  ('00000000-0000-4000-8000-000000001011', '00000000-0000-4000-8000-0000000000b1', 'Search and filters', 'done', unixepoch()),
  ('00000000-0000-4000-8000-000000001012', '00000000-0000-4000-8000-0000000000b1', 'Checkout', 'in_progress', unixepoch()),
  ('00000000-0000-4000-8000-000000001013', '00000000-0000-4000-8000-0000000000b1', 'Order emails', 'in_progress', unixepoch()),
  ('00000000-0000-4000-8000-000000001014', '00000000-0000-4000-8000-0000000000b1', 'Gift notes', 'planned', unixepoch()),
  ('00000000-0000-4000-8000-000000001015', '00000000-0000-4000-8000-0000000000b2', 'Signup form', 'planned', unixepoch()),
  ('00000000-0000-4000-8000-000000001016', '00000000-0000-4000-8000-0000000000b2', 'Welcome email', 'planned', unixepoch()),
  ('00000000-0000-4000-8000-000000001017', '00000000-0000-4000-8000-0000000000b3', 'Calendar', 'in_progress', unixepoch()),
  ('00000000-0000-4000-8000-000000001018', '00000000-0000-4000-8000-0000000000b3', 'Reminders', 'planned', unixepoch()),
  ('00000000-0000-4000-8000-000000001019', '00000000-0000-4000-8000-0000000000b4', 'Stock list', 'done', unixepoch()),
  ('00000000-0000-4000-8000-000000001020', '00000000-0000-4000-8000-0000000000b4', 'Low stock alerts', 'done', unixepoch()),
  ('00000000-0000-4000-8000-000000001021', '00000000-0000-4000-8000-0000000000b4', 'Export', 'in_progress', unixepoch()),
  ('00000000-0000-4000-8000-000000002077', '00000000-0000-4000-8000-0000000000b7', 'Gift card page', 'done', unixepoch()),
  ('00000000-0000-4000-8000-000000002078', '00000000-0000-4000-8000-0000000000b7', 'Card by email', 'done', unixepoch());

INSERT INTO milestones (id, project_id, title, kind, date) VALUES
  ('00000000-0000-4000-8000-000000001022', '00000000-0000-4000-8000-0000000000b1', 'Scope agreed', 'key_date', date('now', '-13 days')),
  ('00000000-0000-4000-8000-000000001023', '00000000-0000-4000-8000-0000000000b1', 'First demo', 'commitment', date('now', '-7 days')),
  ('00000000-0000-4000-8000-000000001024', '00000000-0000-4000-8000-0000000000b1', 'Checkout ready to test', 'commitment', date('now', '+2 days')),
  ('00000000-0000-4000-8000-000000001025', '00000000-0000-4000-8000-0000000000b1', 'Launch', 'commitment', date('now', '+7 days')),
  ('00000000-0000-4000-8000-000000001026', '00000000-0000-4000-8000-0000000000b2', 'Start', 'key_date', date('now', '+14 days')),
  ('00000000-0000-4000-8000-000000001027', '00000000-0000-4000-8000-0000000000b2', 'Launch', 'commitment', date('now', '+23 days')),
  ('00000000-0000-4000-8000-000000001028', '00000000-0000-4000-8000-0000000000b3', 'Scope agreed', 'key_date', date('now', '-4 days')),
  ('00000000-0000-4000-8000-000000001029', '00000000-0000-4000-8000-0000000000b3', 'First demo', 'commitment', date('now', '+3 days')),
  ('00000000-0000-4000-8000-000000001030', '00000000-0000-4000-8000-0000000000b3', 'Launch', 'commitment', date('now', '+16 days')),
  ('00000000-0000-4000-8000-000000001031', '00000000-0000-4000-8000-0000000000b4', 'Scope agreed', 'key_date', date('now', '-18 days')),
  ('00000000-0000-4000-8000-000000001032', '00000000-0000-4000-8000-0000000000b4', 'First demo', 'commitment', date('now', '-9 days')),
  ('00000000-0000-4000-8000-000000001033', '00000000-0000-4000-8000-0000000000b4', 'Launch', 'commitment', date('now', '+2 days')),
  ('00000000-0000-4000-8000-000000001063', '00000000-0000-4000-8000-0000000000b5', 'Security check', 'commitment', date('now', '-34 days')),
  ('00000000-0000-4000-8000-000000001064', '00000000-0000-4000-8000-0000000000b5', 'New opening hours online', 'commitment', date('now', '+3 days')),
  ('00000000-0000-4000-8000-000000001065', '00000000-0000-4000-8000-0000000000b5', 'Next security check', 'commitment', date('now', '+27 days'));

INSERT INTO milestones (id, project_id, title, kind, date) VALUES
  ('00000000-0000-4000-8000-000000002073', '00000000-0000-4000-8000-0000000000b7', 'Scope agreed', 'key_date', date('now', '-40 days')),
  ('00000000-0000-4000-8000-000000002074', '00000000-0000-4000-8000-0000000000b7', 'Card design', 'commitment', date('now', '-35 days')),
  ('00000000-0000-4000-8000-000000002075', '00000000-0000-4000-8000-0000000000b7', 'Test card', 'commitment', date('now', '-28 days')),
  ('00000000-0000-4000-8000-000000002076', '00000000-0000-4000-8000-0000000000b7', 'Launch', 'commitment', date('now', '-21 days'));

-- What happened on the dates that are in the past.
UPDATE milestones SET status = 'done'
  WHERE id LIKE '00000000-0000-4000-8000-%' AND date < date('now');
UPDATE milestones SET moved_from = date('now', '-1 days')
  WHERE id = '00000000-0000-4000-8000-000000001033';

UPDATE milestones SET moved_from = date('now', '-30 days')
  WHERE id = '00000000-0000-4000-8000-000000002075';

INSERT INTO requests (id, project_id, title, needed_by, created_at, received_on) VALUES
  ('00000000-0000-4000-8000-000000001040', '00000000-0000-4000-8000-0000000000b1', 'Final logo for the email header', date('now', '+2 days'), unixepoch(), NULL),
  ('00000000-0000-4000-8000-000000001041', '00000000-0000-4000-8000-0000000000b1', 'Approval of the photo sizes', NULL, unixepoch(), date('now', '-7 days')),
  ('00000000-0000-4000-8000-000000001042', '00000000-0000-4000-8000-0000000000b3', 'Opening hours for the holidays', date('now', '+5 days'), unixepoch(), NULL);

INSERT INTO approvals (id, project_id, title, details, created_at) VALUES
  ('00000000-0000-4000-8000-000000001050', '00000000-0000-4000-8000-0000000000b1', 'Add gift notes to the shop', 'Customers can write a short note at the checkout. The launch date stays the same.', unixepoch('now', '-1 days')),
  ('00000000-0000-4000-8000-000000001051', '00000000-0000-4000-8000-0000000000b3', 'Reminders by text message', 'This adds one day of work. Launch moves by one day.', unixepoch());
UPDATE approvals SET approved_on = date('now'), approved_by = 'Lina Haddad', approved_company = 'Fern & Fold'
  WHERE id = '00000000-0000-4000-8000-000000001050';
INSERT INTO approval_records (id, title, details, asked_at, approved_at, person_name, person_email, company, project_name) VALUES
  ('00000000-0000-4000-8000-000000001050', 'Add gift notes to the shop', 'Customers can write a short note at the checkout. The launch date stays the same.', unixepoch('now', '-1 days'), unixepoch(), 'Lina Haddad', 'lina@fernfold.example', 'Fern & Fold', 'Online shop relaunch');

INSERT INTO links (id, project_id, kind, title, url, created_at) VALUES
  ('00000000-0000-4000-8000-000000001034', '00000000-0000-4000-8000-0000000000b1', 'demo', 'Shop demo', 'https://example.com/', unixepoch()),
  ('00000000-0000-4000-8000-000000001035', '00000000-0000-4000-8000-0000000000b1', 'document', 'Agreed scope', 'https://example.com/', unixepoch()),
  ('00000000-0000-4000-8000-000000001036', '00000000-0000-4000-8000-0000000000b1', 'document', 'Brand guide', 'https://example.com/', unixepoch()),
  ('00000000-0000-4000-8000-000000001037', '00000000-0000-4000-8000-0000000000b2', 'document', 'Agreed scope', 'https://example.com/', unixepoch()),
  ('00000000-0000-4000-8000-000000001038', '00000000-0000-4000-8000-0000000000b3', 'document', 'Agreed scope', 'https://example.com/', unixepoch()),
  ('00000000-0000-4000-8000-000000001039', '00000000-0000-4000-8000-0000000000b4', 'demo', 'Dashboard demo', 'https://example.com/', unixepoch());

INSERT INTO payments (id, project_id, kind, label, amount, url, status, created_at) VALUES
  ('00000000-0000-4000-8000-000000001051', '00000000-0000-4000-8000-0000000000b1', 'part', 'First half', '$2,400', 'https://example.com/pay', 'paid', unixepoch()),
  ('00000000-0000-4000-8000-000000001052', '00000000-0000-4000-8000-0000000000b1', 'part', 'Second half', '$2,400', 'https://example.com/pay', 'due', unixepoch());

INSERT INTO invoices (payment_id, number, url, created_at) VALUES
  ('00000000-0000-4000-8000-000000001051', '2027-014', 'https://example.com/invoice', unixepoch()),
  ('00000000-0000-4000-8000-000000001052', '2027-021', 'https://example.com/invoice', unixepoch());

-- Jonas answered the question at the end of the finished project. Lina did not yet.
INSERT INTO testimonials (id, project_id, user_id, person_name, company, words, permission, permission_at, created_at) VALUES
  ('00000000-0000-4000-8000-000000002080', '00000000-0000-4000-8000-0000000000b7', '00000000-0000-4000-8000-0000000000a2', 'Jonas Weber', 'Fern & Fold', 'We never had to ask how it was going. The gift cards were live before the holidays, and the first two sold on the same day.', 'full', unixepoch('now', '-20 days'), unixepoch('now', '-20 days'));

-- The home page of the freelancer. It is off, and the owner sees it under "Preview".
UPDATE home_page SET
  title = 'Online shops that open on the day we agreed.',
  intro = 'I am Maya Rao, a web developer in Lisbon. I design and build shops for small brands.',
  about = 'I work alone, so you speak with the person who builds your shop. Each project has a fixed scope and a fixed end date, and you see every day where it stands.',
  contact = 'maya@northlight.example', place = 'Lisbon', spoken = 'English, Portuguese',
  work_from = '09:00', work_to = '17:00', links = 'https://northlight.example',
  tools = 'Shopify, WooCommerce, TypeScript, Figma, product photos',
  services = '[{"name":"Shop design","text":"Page layout, product photos and texts that answer questions before people ask them"},{"name":"Shop building","text":"A complete shop with payments and delivery that you can run without me"},{"name":"Faster shops","text":"The shop that you have, with pages that load fast on a phone"}]',
  experience = '[{"year":"2014","name":"Designer at Studio Farol","text":"Packaging and first websites for food brands"},{"year":"2017","name":"Web developer at Mercado Sul","text":"A marketplace with 300 sellers"},{"year":"Since 2022","name":"Northlight Studio","text":"31 shops for small brands"}]'
WHERE title = '';
INSERT INTO home_projects (id, project_id, title, text, year, is_shown, is_first, show_client, created_at) VALUES
  ('00000000-0000-4000-8000-000000002090', '00000000-0000-4000-8000-0000000000b7', 'Gift cards that sold on the first day', 'Customers buy a gift card and send it by email. I designed the page and connected it to the shop.', '', 1, 1, 1, unixepoch()),
  ('00000000-0000-4000-8000-000000002091', NULL, 'Course bookings for a pottery studio', 'A calendar, payments and a waiting list. The studio runs it without me.', '2023', 1, 0, 0, unixepoch());
UPDATE testimonials SET on_home = 1 WHERE id = '00000000-0000-4000-8000-000000002080';
INSERT INTO offers (id, name, included, day_count, price, type_id, is_shown, created_at) VALUES
  ('00000000-0000-4000-8000-0000000020a0', 'A new shop', 'Up to 50 products
Payments and delivery
One hour of training', 21, '€3,900', 'fixed', 1, unixepoch()),
  ('00000000-0000-4000-8000-0000000020a1', 'Shop check', 'A test on a phone and a computer
A list of what to correct first
One call about the results', 5, '€450', 'fixed', 1, unixepoch()),
  ('00000000-0000-4000-8000-0000000020a2', 'Shop care', 'Updates of the shop
Two hours of small changes
An answer in one working day', NULL, 'from €180', 'support', 1, unixepoch());
