ALTER TABLE videos
    -- From then on it's gone for everyone, and soon after it's deleted.
    ADD COLUMN expires_at    TIMESTAMPTZ,
    ADD COLUMN password_hash TEXT,
    DROP CONSTRAINT videos_visibility_check,
    ADD CONSTRAINT videos_visibility_check CHECK (visibility IN ('private', 'link', 'password')),
    ADD CONSTRAINT videos_password CHECK (visibility <> 'password' OR password_hash IS NOT NULL);
CREATE INDEX videos_expiry ON videos (expires_at) WHERE expires_at IS NOT NULL;

-- Given to a browser that entered the right password. Removing them locks
-- everyone out again.
CREATE TABLE passes (
    token_hash BYTEA PRIMARY KEY,
    video_id   UUID NOT NULL REFERENCES videos (id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX passes_video ON passes (video_id);
