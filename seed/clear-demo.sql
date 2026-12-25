-- Removes the demo data, with everything that people added to the demo projects.
-- Random ids never start like this, so other customers and projects stay.
DELETE FROM projects WHERE id LIKE '00000000-0000-4000-8000-%';
DELETE FROM users WHERE id LIKE '00000000-0000-4000-8000-%';
DELETE FROM approval_records WHERE id LIKE '00000000-0000-4000-8000-%';
DELETE FROM customers WHERE id LIKE '00000000-0000-4000-8000-%';
DELETE FROM home_projects WHERE id LIKE '00000000-0000-4000-8000-%';
DELETE FROM offers WHERE id LIKE '00000000-0000-4000-8000-%';
UPDATE home_page SET is_on = 0, title = '', intro = '', about = '', contact = '', place = '', spoken = '',
  work_from = '', work_to = '', links = '', tools = '', services = '[]', experience = '[]'
WHERE contact = 'maya@northlight.example';
