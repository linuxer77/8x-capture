-- What could be read on screen in a shared video. The owner's browser reads the finished
-- copy, so nothing that was hidden or cut off is in it.
CREATE TABLE screens (
    video_id UUID PRIMARY KEY REFERENCES videos (id) ON DELETE CASCADE,
    read_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- One line of text, from when it appeared until it was gone. Its place is a share of the picture.
CREATE TABLE screen_lines (
    id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    video_id UUID NOT NULL REFERENCES screens (video_id) ON DELETE CASCADE,
    start_ms INTEGER NOT NULL,
    end_ms   INTEGER NOT NULL,
    x        REAL NOT NULL,
    y        REAL NOT NULL,
    w        REAL NOT NULL,
    h        REAL NOT NULL,
    text     TEXT NOT NULL,
    -- Where each word starts, so that a part of a line can be selected on the picture.
    words    REAL[] NOT NULL
);
CREATE INDEX screen_lines_video ON screen_lines (video_id, start_ms);
