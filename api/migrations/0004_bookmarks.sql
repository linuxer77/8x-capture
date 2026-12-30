CREATE TABLE bookmarks (
    id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    video_id UUID NOT NULL REFERENCES videos (id) ON DELETE CASCADE,
    at_ms    INTEGER NOT NULL,
    label    TEXT NOT NULL CHECK (label IN ('bug', 'change', 'decision')),
    note     TEXT NOT NULL DEFAULT ''
);
CREATE INDEX bookmarks_video ON bookmarks (video_id, at_ms);
