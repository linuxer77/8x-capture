ALTER TABLE videos ADD COLUMN comments_on BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE comments (
    -- Version 7, so sorting by id is sorting by age.
    id          UUID PRIMARY KEY,
    video_id    UUID NOT NULL REFERENCES videos (id) ON DELETE CASCADE,
    at_ms       INTEGER NOT NULL,
    kind        TEXT NOT NULL CHECK (kind IN ('text', 'reaction')),
    body        TEXT NOT NULL,
    -- Either an account, or a guest: the name they gave, and a hash of the
    -- cookie that lets them delete what they wrote.
    author_id   UUID REFERENCES users (id),
    guest_name  TEXT,
    guest_token BYTEA,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((author_id IS NULL) = (guest_token IS NOT NULL))
);
CREATE INDEX comments_video ON comments (video_id, at_ms, id);
