-- Removes the demo data, with everything that people added to the demo projects.
-- Random ids never start like this, so other customers and projects stay.
DELETE FROM projects WHERE id LIKE '00000000-0000-4000-8000-%';
DELETE FROM users WHERE id LIKE '00000000-0000-4000-8000-%';
DELETE FROM approval_records WHERE id LIKE '00000000-0000-4000-8000-%';
DELETE FROM customers WHERE id LIKE '00000000-0000-4000-8000-%';
