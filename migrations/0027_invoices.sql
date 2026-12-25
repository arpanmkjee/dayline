-- The invoice of a payment, as a PDF in the file storage or as a link. Dayline
-- never makes an invoice. It is not in "files", because a team member can open
-- those and must not see payments.
CREATE TABLE invoices (
  payment_id TEXT PRIMARY KEY REFERENCES payments (id) ON DELETE CASCADE,
  -- As the agency typed it, such as "2027-014". It can be empty.
  number TEXT NOT NULL,
  url TEXT CHECK (url LIKE 'https://%'),
  -- The id in the file storage, and the name that a download gets.
  file_id TEXT,
  file_name TEXT,
  created_at INTEGER NOT NULL,
  CHECK ((url IS NULL) <> (file_id IS NULL)),
  CHECK ((file_id IS NULL) = (file_name IS NULL))
) STRICT;

CREATE TRIGGER invoices_deleted AFTER DELETE ON invoices WHEN OLD.file_id IS NOT NULL
BEGIN
  INSERT OR IGNORE INTO file_trash (id) VALUES (OLD.file_id);
END;
