-- Whether the people who can watch a video can also save it as a file.
ALTER TABLE videos ADD COLUMN downloads_on BOOLEAN NOT NULL DEFAULT false;
