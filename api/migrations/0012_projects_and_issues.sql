-- A product a team works on. Its name in an address ends in a few random letters,
-- so that nobody can find out which names are taken.
CREATE TABLE projects (
    id           UUID PRIMARY KEY,
    workspace_id UUID NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
    slug         TEXT NOT NULL UNIQUE,
    name         TEXT NOT NULL,
    created_by   UUID NOT NULL REFERENCES users (id),
    -- Open to the whole workspace, or only to the people in `project_people`.
    everyone     BOOLEAN NOT NULL DEFAULT true,
    -- The newest issue's number.
    issues       INTEGER NOT NULL DEFAULT 0,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX projects_workspace ON projects (workspace_id);

CREATE TABLE project_people (
    project_id UUID NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    user_id    UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    PRIMARY KEY (project_id, user_id)
);

-- The parts of a product, such as Frontend and Backend.
CREATE TABLE areas (
    id         UUID PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    position   INTEGER NOT NULL
);
CREATE INDEX areas_project ON areas (project_id, position);

CREATE TABLE issues (
    id          UUID PRIMARY KEY,
    project_id  UUID NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    number      INTEGER NOT NULL,
    title       TEXT NOT NULL,
    -- False while the title is ours, and may still get a better one from the handoff.
    named       BOOLEAN NOT NULL,
    details     TEXT NOT NULL DEFAULT '',
    area_id     UUID REFERENCES areas (id) ON DELETE SET NULL,
    reporter_id UUID NOT NULL REFERENCES users (id),
    assignee_id UUID REFERENCES users (id),
    video_id    UUID REFERENCES videos (id) ON DELETE SET NULL,
    done_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (project_id, number)
);
CREATE INDEX issues_assignee ON issues (assignee_id) WHERE done_at IS NULL;
CREATE INDEX issues_video ON issues (video_id) WHERE video_id IS NOT NULL;

-- What happened to an issue, in order: version 7 ids sort by age.
CREATE TABLE issue_events (
    id         UUID PRIMARY KEY,
    issue_id   UUID NOT NULL REFERENCES issues (id) ON DELETE CASCADE,
    author_id  UUID NOT NULL REFERENCES users (id),
    kind       TEXT NOT NULL CHECK (kind IN ('comment', 'completed', 'reopened', 'assigned', 'moved')),
    -- What they wrote. For 'assigned' and 'moved', the name of the person or area at that time.
    body       TEXT NOT NULL DEFAULT '',
    -- The moment in the issue's video it's about.
    at_ms      INTEGER,
    video_id   UUID REFERENCES videos (id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX issue_events_issue ON issue_events (issue_id, id);
CREATE INDEX issue_events_video ON issue_events (video_id) WHERE video_id IS NOT NULL;

-- Who is in which project. Leaving the workspace always ends it. Only `access.rs` reads this.
CREATE VIEW project_access AS
SELECT p.id AS project_id, m.user_id,
    m.user_id IN (w.owner_id, p.created_by) AS manages
FROM projects p
JOIN workspaces w ON w.id = p.workspace_id
JOIN workspace_members m ON m.workspace_id = p.workspace_id
WHERE p.everyone OR m.user_id IN (w.owner_id, p.created_by)
    OR EXISTS (SELECT FROM project_people WHERE project_id = p.id AND user_id = m.user_id);

-- Videos that were put in a project's issues, which everyone in it can watch.
CREATE VIEW project_videos AS
SELECT video_id, project_id FROM issues WHERE video_id IS NOT NULL
UNION
SELECT e.video_id, i.project_id FROM issue_events e JOIN issues i ON i.id = e.issue_id
WHERE e.video_id IS NOT NULL;

-- Read like a column of a video: SELECT videos.*, videos.in_issue.
CREATE FUNCTION in_issue(videos) RETURNS BOOLEAN LANGUAGE SQL STABLE
    AS 'SELECT EXISTS (SELECT FROM project_videos WHERE video_id = $1.id)';
