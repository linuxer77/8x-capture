CREATE TABLE videos (
    -- Version 7, so sorting by id is sorting by age.
    id          UUID PRIMARY KEY,
    owner_id    UUID NOT NULL REFERENCES users (id),
    -- What people see in the link. 128 random bits.
    share_id    TEXT NOT NULL UNIQUE,
    title       TEXT NOT NULL,
    status      TEXT NOT NULL DEFAULT 'uploading' CHECK (status IN ('uploading', 'ready', 'failed')),
    visibility  TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'link')),
    duration_ms INTEGER NOT NULL,
    width       INTEGER NOT NULL,
    height      INTEGER NOT NULL,
    size        BIGINT NOT NULL,
    -- Storage's name for the unfinished upload. Empty once it's put together.
    upload_id   TEXT,
    has_poster  BOOLEAN NOT NULL DEFAULT false,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX videos_owner ON videos (owner_id, id DESC);
CREATE INDEX videos_unfinished ON videos (created_at) WHERE status = 'uploading';

-- Files waiting to be removed from storage. A row goes only after the file has.
CREATE TABLE file_deletions (
    id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    key       TEXT NOT NULL,
    upload_id TEXT,
    attempts  INTEGER NOT NULL DEFAULT 0,
    run_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX file_deletions_due ON file_deletions (run_at);
