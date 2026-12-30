CREATE TABLE workspaces (
    id         UUID PRIMARY KEY,
    name       TEXT NOT NULL,
    owner_id   UUID NOT NULL REFERENCES users (id),
    -- The end of the invite link. Making a new one stops the old link.
    invite     TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- The owner is a member too.
CREATE TABLE workspace_members (
    workspace_id UUID NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
    user_id      UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    joined_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id, user_id)
);
CREATE INDEX workspace_members_user ON workspace_members (user_id);

-- Every member can watch it. It still belongs to whoever made it.
ALTER TABLE videos ADD COLUMN workspace_id UUID REFERENCES workspaces (id) ON DELETE SET NULL;
CREATE INDEX videos_workspace ON videos (workspace_id, id DESC) WHERE workspace_id IS NOT NULL;

-- For coding agents. They can only read. As with sessions, only a hash is kept.
CREATE TABLE agent_keys (
    id         UUID PRIMARY KEY,
    user_id    UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    token_hash BYTEA NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    used_at    TIMESTAMPTZ
);
CREATE INDEX agent_keys_user ON agent_keys (user_id);
