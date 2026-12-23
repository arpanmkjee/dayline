-- A link to the page of a payment provider. Dayline never handles the payment.
ALTER TABLE projects ADD COLUMN payment_label TEXT NOT NULL DEFAULT '';
ALTER TABLE projects ADD COLUMN payment_url TEXT CHECK (payment_url LIKE 'https://%');
