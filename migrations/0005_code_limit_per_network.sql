-- A keyed hash of the network that asked for a code. With it, one stranger
-- cannot use up all the codes of a person whose email address they know.
ALTER TABLE login_codes ADD COLUMN network_hash TEXT;
