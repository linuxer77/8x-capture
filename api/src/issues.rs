//! Something to fix in a project, usually with a video that shows it.

use axum::{
    Json,
    extract::{Path, State},
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use serde::{Deserialize, Serialize};
use sqlx::{PgConnection, PgPool};
use time::OffsetDateTime;
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use crate::{
    AppState,
    access::{self, InProject},
    auth::{CurrentUser, Limit},
    error::{ApiError, ApiJson, ErrorBody},
    videos,
};

const LONGEST: usize = 10_000;
const BY_PERSON: Limit = Limit { name: "issue-person", max: 120, minutes: 10 };

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(my_issues))
        .routes(routes!(list_issues, create_issue))
        .routes(routes!(read_issue, change_issue, delete_issue))
        .routes(routes!(assign_issue))
        .routes(routes!(add_event))
        .routes(routes!(remove_event))
}

/// An issue as it looks in a list.
#[derive(Serialize, ToSchema, sqlx::FromRow)]
pub struct IssueSummary {
    /// The project's name in an address.
    pub project: String,
    pub project_name: String,
    pub number: i32,
    pub title: String,
    pub done: bool,
    /// Missing when its area was removed.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub area_id: Option<Uuid>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub area_name: Option<String>,
    pub reporter_id: Uuid,
    pub reporter_name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub assignee_id: Option<Uuid>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub assignee_name: Option<String>,
    /// The video that shows it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub share_id: Option<String>,
    pub has_poster: bool,
    pub comments: i64,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
}

#[derive(Clone, Copy, PartialEq, Serialize, Deserialize, ToSchema, sqlx::Type)]
#[serde(rename_all = "lowercase")]
#[sqlx(type_name = "text", rename_all = "lowercase")]
pub enum EventKind {
    Comment,
    Completed,
    Reopened,
    Assigned,
    Moved,
}

#[derive(Serialize, ToSchema, sqlx::FromRow)]
pub struct IssueEvent {
    pub id: Uuid,
    pub kind: EventKind,
    /// What they wrote, or the name of whoever or whatever it was given to.
    pub body: String,
    /// The moment in the issue's video it's about.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub at_ms: Option<i32>,
    /// A video that came with it, such as one that shows it's fixed.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub share_id: Option<String>,
    pub author_name: String,
    /// By the person asking.
    pub mine: bool,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
}

#[derive(Serialize, ToSchema)]
pub struct Issue {
    #[serde(flatten)]
    pub summary: IssueSummary,
    pub details: String,
    pub events: Vec<IssueEvent>,
    /// The person asking reported it or manages the project.
    pub can_delete: bool,
}

#[derive(Deserialize, ToSchema)]
pub struct NewIssue {
    /// Needed without a video. With one, we name it from the recording.
    pub title: Option<String>,
    #[serde(default)]
    pub details: String,
    pub area_id: Uuid,
    pub assignee_id: Option<Uuid>,
    /// Your own video. Everyone in the project can watch it from then on.
    pub video_id: Option<Uuid>,
}

#[derive(Deserialize, ToSchema)]
pub struct IssueChange {
    pub title: Option<String>,
    pub details: Option<String>,
    pub area_id: Option<Uuid>,
}

#[derive(Deserialize, ToSchema)]
pub struct Assignment {
    /// Missing means nobody.
    pub person: Option<Uuid>,
}

#[derive(Deserialize, ToSchema)]
pub struct NewEvent {
    /// `comment`, `completed` or `reopened`.
    pub kind: EventKind,
    #[serde(default)]
    pub body: String,
    pub at_ms: Option<i32>,
    /// Your own video. Everyone in the project can watch it from then on.
    pub video_id: Option<Uuid>,
}

fn fresh(body: impl Serialize) -> Response {
    ([(header::CACHE_CONTROL, "no-store")], Json(body)).into_response()
}

fn invalid(field: &'static str, message: &'static str) -> ApiError {
    ApiError::Invalid { field, code: "issue_invalid", message }
}

fn valid_text(text: &str) -> Result<String, ApiError> {
    if text.chars().count() > LONGEST {
        return Err(invalid("body", "Use up to 10,000 characters."));
    }
    Ok(text.trim().to_owned())
}

/// The issue's own id.
async fn find(db: &PgPool, project: &InProject, number: i32) -> Result<Uuid, ApiError> {
    sqlx::query_scalar("SELECT id FROM issues WHERE project_id = $1 AND number = $2")
        .bind(project.id)
        .bind(number)
        .fetch_optional(db)
        .await?
        .ok_or(ApiError::NotFound)
}

/// Someone can only give a video that's theirs, and only once it has arrived.
async fn own_video(db: &PgPool, id: Option<Uuid>, user: Uuid) -> Result<(), ApiError> {
    let Some(id) = id else { return Ok(()) };
    let video = videos::owned(db, id, user).await?;
    if video.status == "ready" {
        Ok(())
    } else {
        Err(invalid("video_id", "That video hasn't finished uploading."))
    }
}

async fn area_name(db: &PgPool, project: Uuid, area: Uuid) -> Result<String, ApiError> {
    sqlx::query_scalar("SELECT name FROM areas WHERE id = $1 AND project_id = $2")
        .bind(area)
        .bind(project)
        .fetch_optional(db)
        .await?
        .ok_or(invalid("area_id", "That area isn't in this project any more."))
}

async fn record(
    change: &mut PgConnection,
    issue: Uuid,
    author: Uuid,
    kind: EventKind,
    body: &str,
    (at_ms, video): (Option<i32>, Option<Uuid>),
) -> Result<(), sqlx::Error> {
    sqlx::query(
        "INSERT INTO issue_events (id, issue_id, author_id, kind, body, at_ms, video_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)",
    )
    .bind(Uuid::now_v7())
    .bind(issue)
    .bind(author)
    .bind(kind)
    .bind(body)
    .bind(at_ms)
    .bind(video)
    .execute(change)
    .await?;
    Ok(())
}

pub async fn read(
    db: &PgPool,
    project: &InProject,
    number: i32,
    user: Uuid,
) -> Result<Issue, ApiError> {
    let id = find(db, project, number).await?;
    let (summary, details) = access::issue(db, id).await?.ok_or(ApiError::NotFound)?;
    let events = sqlx::query_as(
        "SELECT e.id, e.kind, e.body, e.at_ms, v.share_id, u.name AS author_name,
             e.author_id = $2 AS mine, e.created_at
         FROM issue_events e JOIN users u ON u.id = e.author_id
         LEFT JOIN videos v ON v.id = e.video_id AND v.status = 'ready'
             AND (v.expires_at IS NULL OR v.expires_at > now())
         WHERE e.issue_id = $1 ORDER BY e.id",
    )
    .bind(id)
    .bind(user)
    .fetch_all(db)
    .await?;
    let can_delete = project.manages || summary.reporter_id == user;
    Ok(Issue { summary, details, events, can_delete })
}

/// Open issues assigned to you, in every project.
#[utoipa::path(
    get,
    path = "/v1/issues",
    responses((status = 200, body = Vec<IssueSummary>), (status = 401, body = ErrorBody))
)]
pub async fn my_issues(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
) -> Result<Response, ApiError> {
    Ok(fresh(access::issues_of(&state.db, user).await?))
}

/// A project's newest 500 issues, open and completed.
#[utoipa::path(
    get,
    path = "/v1/projects/{slug}/issues",
    params(("slug" = String, Path)),
    responses(
        (status = 200, body = Vec<IssueSummary>),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
    )
)]
pub async fn list_issues(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(slug): Path<String>,
) -> Result<Response, ApiError> {
    let project = access::project(&state.db, &slug, user).await?;
    Ok(fresh(access::issues_in(&state.db, &project).await?))
}

/// Report an issue.
#[utoipa::path(
    post,
    path = "/v1/projects/{slug}/issues",
    params(("slug" = String, Path)),
    request_body = NewIssue,
    responses(
        (status = 201, body = Issue),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
        (status = 422, body = ErrorBody),
    )
)]
pub async fn create_issue(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(slug): Path<String>,
    ApiJson(input): ApiJson<NewIssue>,
) -> Result<Response, ApiError> {
    let project = access::project(&state.db, &slug, user).await?;
    BY_PERSON.hit(&state.db, &user.to_string()).await?;
    let details = valid_text(&input.details)?;
    let area = area_name(&state.db, project.id, input.area_id).await?;
    own_video(&state.db, input.video_id, user).await?;
    let given = input.title.as_deref().filter(|title| !title.trim().is_empty());
    let (title, named) = match (given, input.video_id) {
        (Some(title), _) => (videos::valid_title(title)?, true),
        (None, None) => return Err(invalid("title", "Enter a title.")),
        (None, Some(video)) => match first_note(&state.db, video).await? {
            Some(note) => (note, true),
            None => (format!("{area} issue"), false),
        },
    };
    let assignee = match input.assignee_id {
        Some(person) => Some((person, assignable(&state.db, &project, person).await?)),
        None => None,
    };

    let id = Uuid::now_v7();
    let mut change = state.db.begin().await?;
    let number: i32 = sqlx::query_scalar(
        "UPDATE projects SET issues = issues + 1 WHERE id = $1 RETURNING issues",
    )
    .bind(project.id)
    .fetch_one(&mut *change)
    .await?;
    sqlx::query(
        "INSERT INTO issues (id, project_id, number, title, named, details, area_id, reporter_id,
             assignee_id, video_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)",
    )
    .bind(id)
    .bind(project.id)
    .bind(number)
    .bind(title)
    .bind(named)
    .bind(details)
    .bind(input.area_id)
    .bind(user)
    .bind(input.assignee_id)
    .bind(input.video_id)
    .execute(&mut *change)
    .await?;
    if let Some((_, name)) = assignee {
        record(&mut change, id, user, EventKind::Assigned, &name, (None, None)).await?;
    }
    change.commit().await?;
    Ok((StatusCode::CREATED, Json(read(&state.db, &project, number, user).await?)).into_response())
}

/// What they wrote at the first bookmark says more than any title we could make up.
async fn first_note(db: &PgPool, video: Uuid) -> Result<Option<String>, sqlx::Error> {
    sqlx::query_scalar(
        "SELECT left(note, 200) FROM bookmarks WHERE video_id = $1 AND note <> ''
         ORDER BY label <> 'bug', at_ms LIMIT 1",
    )
    .bind(video)
    .fetch_optional(db)
    .await
}

/// The name of someone who can be given this project's issues.
async fn assignable(db: &PgPool, project: &InProject, person: Uuid) -> Result<String, ApiError> {
    access::person_in(db, project, person)
        .await?
        .ok_or(invalid("assignee_id", "That person can't open this project."))
}

/// An issue, and everything that happened to it.
#[utoipa::path(
    get,
    path = "/v1/projects/{slug}/issues/{number}",
    params(("slug" = String, Path), ("number" = i32, Path)),
    responses(
        (status = 200, body = Issue),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
    )
)]
pub async fn read_issue(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path((slug, number)): Path<(String, i32)>,
) -> Result<Response, ApiError> {
    let project = access::project(&state.db, &slug, user).await?;
    Ok(fresh(read(&state.db, &project, number, user).await?))
}

/// Change an issue's title, details or area. Anyone in the project can.
#[utoipa::path(
    patch,
    path = "/v1/projects/{slug}/issues/{number}",
    params(("slug" = String, Path), ("number" = i32, Path)),
    request_body = IssueChange,
    responses(
        (status = 200, body = Issue),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
        (status = 422, body = ErrorBody),
    )
)]
pub async fn change_issue(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path((slug, number)): Path<(String, i32)>,
    ApiJson(input): ApiJson<IssueChange>,
) -> Result<Json<Issue>, ApiError> {
    let project = access::project(&state.db, &slug, user).await?;
    let id = find(&state.db, &project, number).await?;
    let title = input.title.as_deref().map(videos::valid_title).transpose()?;
    let details = input.details.as_deref().map(valid_text).transpose()?;
    let area = match input.area_id {
        Some(area) => Some((area, area_name(&state.db, project.id, area).await?)),
        None => None,
    };
    let mut change = state.db.begin().await?;
    sqlx::query(
        "UPDATE issues SET title = coalesce($2, title), named = named OR $2 IS NOT NULL,
             details = coalesce($3, details) WHERE id = $1",
    )
    .bind(id)
    .bind(title)
    .bind(details)
    .execute(&mut *change)
    .await?;
    if let Some((area, name)) = area {
        let moved = sqlx::query(
            "UPDATE issues SET area_id = $2 WHERE id = $1 AND area_id IS DISTINCT FROM $2",
        )
        .bind(id)
        .bind(area)
        .execute(&mut *change)
        .await?;
        if moved.rows_affected() > 0 {
            record(&mut change, id, user, EventKind::Moved, &name, (None, None)).await?;
        }
    }
    change.commit().await?;
    Ok(Json(read(&state.db, &project, number, user).await?))
}

/// Give an issue to someone in the project, or to nobody.
#[utoipa::path(
    put,
    path = "/v1/projects/{slug}/issues/{number}/assignee",
    params(("slug" = String, Path), ("number" = i32, Path)),
    request_body = Assignment,
    responses(
        (status = 200, body = Issue),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
        (status = 422, body = ErrorBody),
    )
)]
pub async fn assign_issue(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path((slug, number)): Path<(String, i32)>,
    ApiJson(input): ApiJson<Assignment>,
) -> Result<Json<Issue>, ApiError> {
    let project = access::project(&state.db, &slug, user).await?;
    let id = find(&state.db, &project, number).await?;
    let name = match input.person {
        Some(person) => assignable(&state.db, &project, person).await?,
        None => String::new(),
    };
    let mut change = state.db.begin().await?;
    let given = sqlx::query(
        "UPDATE issues SET assignee_id = $2 WHERE id = $1 AND assignee_id IS DISTINCT FROM $2",
    )
    .bind(id)
    .bind(input.person)
    .execute(&mut *change)
    .await?;
    if given.rows_affected() > 0 {
        record(&mut change, id, user, EventKind::Assigned, &name, (None, None)).await?;
    }
    change.commit().await?;
    Ok(Json(read(&state.db, &project, number, user).await?))
}

/// Comment on an issue, complete it or open it again, with or without a video.
#[utoipa::path(
    post,
    path = "/v1/projects/{slug}/issues/{number}/events",
    params(("slug" = String, Path), ("number" = i32, Path)),
    request_body = NewEvent,
    responses(
        (status = 200, body = Issue),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
        (status = 422, body = ErrorBody),
    )
)]
pub async fn add_event(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path((slug, number)): Path<(String, i32)>,
    ApiJson(input): ApiJson<NewEvent>,
) -> Result<Json<Issue>, ApiError> {
    let project = access::project(&state.db, &slug, user).await?;
    let id = find(&state.db, &project, number).await?;
    BY_PERSON.hit(&state.db, &user.to_string()).await?;
    let body = valid_text(&input.body)?;
    own_video(&state.db, input.video_id, user).await?;
    let mut kind = input.kind;
    let mut change = state.db.begin().await?;
    let changed = match kind {
        EventKind::Comment => false,
        EventKind::Completed | EventKind::Reopened => {
            let done = kind == EventKind::Completed;
            sqlx::query(
                "UPDATE issues SET done_at = CASE WHEN $2 THEN now() END
                 WHERE id = $1 AND (done_at IS NOT NULL) <> $2",
            )
            .bind(id)
            .bind(done)
            .execute(&mut *change)
            .await?
            .rows_affected()
                > 0
        }
        _ => return Err(invalid("kind", "That can't be added.")),
    };
    if !changed {
        // Someone else may have completed it first. What was written is still kept.
        kind = EventKind::Comment;
    }
    if changed || !body.is_empty() || input.video_id.is_some() {
        let at = input.at_ms.filter(|at| *at >= 0);
        record(&mut change, id, user, kind, &body, (at, input.video_id)).await?;
    } else if input.kind == EventKind::Comment {
        return Err(invalid("body", "Write something first."));
    }
    change.commit().await?;
    Ok(Json(read(&state.db, &project, number, user).await?))
}

/// Delete your own comment. A video in it can no longer be watched by the project.
#[utoipa::path(
    delete,
    path = "/v1/projects/{slug}/issues/{number}/events/{id}",
    params(("slug" = String, Path), ("number" = i32, Path), ("id" = Uuid, Path)),
    responses((status = 204), (status = 401, body = ErrorBody), (status = 404, body = ErrorBody))
)]
pub async fn remove_event(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path((slug, number, event)): Path<(String, i32, Uuid)>,
) -> Result<StatusCode, ApiError> {
    let project = access::project(&state.db, &slug, user).await?;
    let id = find(&state.db, &project, number).await?;
    let gone = sqlx::query(
        "DELETE FROM issue_events
         WHERE id = $1 AND issue_id = $2 AND author_id = $3 AND kind = 'comment'",
    )
    .bind(event)
    .bind(id)
    .bind(user)
    .execute(&state.db)
    .await?;
    if gone.rows_affected() == 0 { Err(ApiError::NotFound) } else { Ok(StatusCode::NO_CONTENT) }
}

/// Delete an issue you reported, or any in a project you manage.
#[utoipa::path(
    delete,
    path = "/v1/projects/{slug}/issues/{number}",
    params(("slug" = String, Path), ("number" = i32, Path)),
    responses((status = 204), (status = 401, body = ErrorBody), (status = 404, body = ErrorBody))
)]
pub async fn delete_issue(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path((slug, number)): Path<(String, i32)>,
) -> Result<StatusCode, ApiError> {
    let project = access::project(&state.db, &slug, user).await?;
    let gone = sqlx::query(
        "DELETE FROM issues WHERE project_id = $1 AND number = $2 AND ($3 OR reporter_id = $4)",
    )
    .bind(project.id)
    .bind(number)
    .bind(project.manages)
    .bind(user)
    .execute(&state.db)
    .await?;
    if gone.rows_affected() == 0 { Err(ApiError::NotFound) } else { Ok(StatusCode::NO_CONTENT) }
}
