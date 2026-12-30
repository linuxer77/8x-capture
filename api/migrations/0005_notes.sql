-- Work that takes a while. A row stays until its result has been saved.
CREATE TABLE jobs (
    video_id UUID NOT NULL REFERENCES videos (id) ON DELETE CASCADE,
    kind     TEXT NOT NULL CHECK (kind IN ('transcript', 'plan')),
    attempts INTEGER NOT NULL DEFAULT 0,
    run_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (video_id, kind)
);
CREATE INDEX jobs_due ON jobs (run_at);

CREATE TABLE transcripts (
    video_id   UUID PRIMARY KEY REFERENCES videos (id) ON DELETE CASCADE,
    status     TEXT NOT NULL CHECK (status IN ('sending', 'working', 'ready', 'silent', 'failed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE transcript_lines (
    id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    video_id UUID NOT NULL REFERENCES transcripts (video_id) ON DELETE CASCADE,
    start_ms INTEGER NOT NULL,
    end_ms   INTEGER NOT NULL,
    text     TEXT NOT NULL
);
CREATE INDEX transcript_lines_video ON transcript_lines (video_id, start_ms);

CREATE TABLE plans (
    video_id      UUID PRIMARY KEY REFERENCES videos (id) ON DELETE CASCADE,
    status        TEXT NOT NULL CHECK (status IN ('working', 'ready', 'refused', 'failed')),
    body          JSONB,
    model         TEXT,
    input_tokens  BIGINT,
    output_tokens BIGINT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- What each person has used this month. The first day stands for the month.
CREATE TABLE usage (
    user_id       UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    month         DATE NOT NULL,
    transcript_ms BIGINT NOT NULL DEFAULT 0,
    plans         INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, month)
);
