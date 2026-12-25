-- The agency asks for a payment when it is time to pay. The customer then sees
-- it at the top of the page, with the other things that the agency needs.
ALTER TABLE payments ADD COLUMN asked INTEGER NOT NULL DEFAULT 0 CHECK (asked IN (0, 1));
