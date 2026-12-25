-- The public page of the freelancer, on their own installation. It is off until
-- they turn it on, and a part without content does not show.
CREATE TABLE home_page (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  is_on INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL DEFAULT '',
  intro TEXT NOT NULL DEFAULT '',
  about TEXT NOT NULL DEFAULT '',
  photo_id TEXT,
  photo_type TEXT,
  -- An email address, or a link that starts with https://.
  contact TEXT NOT NULL DEFAULT '',
  place TEXT NOT NULL DEFAULT '',
  -- As the owner typed them, such as "English, Portuguese".
  spoken TEXT NOT NULL DEFAULT '',
  -- Such as "09:00". Both are empty, or none is.
  work_from TEXT NOT NULL DEFAULT '',
  work_to TEXT NOT NULL DEFAULT '',
  -- One on each line.
  links TEXT NOT NULL DEFAULT '',
  tools TEXT NOT NULL DEFAULT '',
  -- JSON: a list of { name, text }, and a list of { year, name, text }.
  services TEXT NOT NULL DEFAULT '[]',
  experience TEXT NOT NULL DEFAULT '[]',
  CHECK ((photo_id IS NULL) = (photo_type IS NULL)),
  CHECK ((work_from = '') = (work_to = ''))
) STRICT;
INSERT INTO home_page (id) VALUES (1);

CREATE TRIGGER home_photo_changed AFTER UPDATE OF photo_id ON home_page
WHEN OLD.photo_id IS NOT NULL AND OLD.photo_id IS NOT NEW.photo_id
BEGIN
  INSERT OR IGNORE INTO file_trash (id) VALUES (OLD.photo_id);
END;

-- What visitors read about a project. The owner writes it, so nothing of the
-- project itself is public. Without a project, it is work from outside Dayline.
CREATE TABLE home_projects (
  id TEXT PRIMARY KEY,
  project_id TEXT UNIQUE REFERENCES projects (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  text TEXT NOT NULL,
  -- For work from outside Dayline, such as "2023".
  year TEXT NOT NULL,
  is_shown INTEGER NOT NULL,
  is_first INTEGER NOT NULL,
  show_client INTEGER NOT NULL,
  picture_id TEXT,
  picture_type TEXT,
  created_at INTEGER NOT NULL,
  CHECK ((picture_id IS NULL) = (picture_type IS NULL))
) STRICT;

CREATE TRIGGER home_projects_deleted AFTER DELETE ON home_projects WHEN OLD.picture_id IS NOT NULL
BEGIN
  INSERT OR IGNORE INTO file_trash (id) VALUES (OLD.picture_id);
END;
CREATE TRIGGER home_picture_changed AFTER UPDATE OF picture_id ON home_projects
WHEN OLD.picture_id IS NOT NULL AND OLD.picture_id IS NOT NEW.picture_id
BEGIN
  INSERT OR IGNORE INTO file_trash (id) VALUES (OLD.picture_id);
END;

-- Fixed packages that are the same for everybody. A new project can start from one.
CREATE TABLE offers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  -- One on each line. They become the features of a project.
  included TEXT NOT NULL,
  day_count INTEGER,
  -- As the owner typed it, such as "from €180". It can be empty.
  price TEXT NOT NULL,
  -- The id of a type of Dayline, or of a type of the agency that may be gone.
  type_id TEXT NOT NULL,
  is_shown INTEGER NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;

-- The owner selects each testimonial for the page.
ALTER TABLE testimonials ADD COLUMN on_home INTEGER NOT NULL DEFAULT 0;
