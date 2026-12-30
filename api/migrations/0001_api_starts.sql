-- One row per API start. Shows on the status page, and proves that data
-- survives a restart or a new deploy.
CREATE TABLE api_starts (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    version    TEXT NOT NULL,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
