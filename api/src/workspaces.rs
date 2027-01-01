//! Places where a team keeps its projects and videos together. On the website they're called organizations.

use axum::{
    Json,
    extract::{Path, State},
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use crate::{
    AppState, access,
    auth::{CurrentUser, random_token},
    error::{ApiError, ApiJson, ErrorBody},
    videos::{OwnVideo, owned},
};

const MOST_OWNED: i64 = 20;
const MOST_MEMBERS: i64 = 100;

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(list_workspaces, create_workspace))
        .routes(routes!(read_workspace, delete_workspace))
        .routes(routes!(new_invite))
        .routes(routes!(remove_member))
        .routes(routes!(read_invite, join_workspace))
        .routes(routes!(place_video))
}

#[derive(Serialize, ToSchema, sqlx::FromRow)]
pub struct WorkspaceSummary {
    pub id: Uuid,
    pub name: String,
    pub members: i64,
    pub videos: i64,
}

#[derive(Serialize, ToSchema, sqlx::FromRow)]
pub struct Member {
    pub id: Uuid,
    pub name: String,
    pub owner: bool,
    /// The person asking.
    pub you: bool,
}

#[derive(Serialize, ToSchema, sqlx::FromRow)]
pub struct WorkspaceVideo {
    pub id: Uuid,
    pub share_id: String,
    pub title: String,
    pub duration_ms: i32,
    pub has_poster: bool,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
    pub owner_name: String,
}

#[derive(Serialize, ToSchema)]
pub struct Workspace {
    pub id: Uuid,
    pub name: String,
    pub members: Vec<Member>,
    /// The newest 100.
    pub videos: Vec<WorkspaceVideo>,
    /// The end of the invite link. Only its owner sees it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub invite: Option<String>,
}

#[derive(Deserialize, ToSchema)]
pub struct NewWorkspace {
    pub name: String,
}

#[derive(Serialize, ToSchema)]
pub struct Invite {
    pub token: String,
}

/// What someone sees before they join.
#[derive(Serialize, ToSchema)]
pub struct Invitation {
    pub workspace_id: Uuid,
    pub name: String,
    pub from: String,
    /// They're in it already.
    pub joined: bool,
}

#[derive(Deserialize, ToSchema)]
pub struct Placement {
    /// Missing takes it out.
    pub workspace_id: Option<Uuid>,
}

fn fresh(body: impl Serialize) -> Response {
    ([(header::CACHE_CONTROL, "no-store")], Json(body)).into_response()
}

fn invalid(field: &'static str, code: &'static str, message: &'static str) -> ApiError {
    ApiError::Invalid { field, code, message }
}

async fn owned_by(db: &PgPool, id: Uuid, user: Uuid) -> Result<(), ApiError> {
    let owned: bool = sqlx::query_scalar(
        "SELECT EXISTS (SELECT FROM workspaces WHERE id = $1 AND owner_id = $2)",
    )
    .bind(id)
    .bind(user)
    .fetch_one(db)
    .await?;
    if owned { Ok(()) } else { Err(ApiError::NotFound) }
}

/// The workspaces someone is in.
#[utoipa::path(
    get,
    path = "/v1/workspaces",
    responses((status = 200, body = Vec<WorkspaceSummary>), (status = 401, body = ErrorBody))
)]
pub async fn list_workspaces(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
) -> Result<Response, ApiError> {
    let all: Vec<WorkspaceSummary> = sqlx::query_as(
        "SELECT w.id, w.name,
             (SELECT count(*) FROM workspace_members WHERE workspace_id = w.id) AS members,
             (SELECT count(*) FROM videos WHERE workspace_id = w.id AND status = 'ready'
                  AND (expires_at IS NULL OR expires_at > now())) AS videos
         FROM workspaces w JOIN workspace_members m ON m.workspace_id = w.id
         WHERE m.user_id = $1 ORDER BY w.name, w.id",
    )
    .bind(user)
    .fetch_all(&state.db)
    .await?;
    Ok(fresh(all))
}

/// Create a workspace.
#[utoipa::path(
    post,
    path = "/v1/workspaces",
    request_body = NewWorkspace,
    responses(
        (status = 201, body = WorkspaceSummary),
        (status = 401, body = ErrorBody),
        (status = 422, body = ErrorBody),
    )
)]
pub async fn create_workspace(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    ApiJson(input): ApiJson<NewWorkspace>,
) -> Result<Response, ApiError> {
    let name = input.name.split_whitespace().collect::<Vec<_>>().join(" ");
    if name.is_empty() || name.chars().count() > 60 || name.chars().any(char::is_control) {
        return Err(invalid("name", "name_invalid", "Use between 1 and 60 characters."));
    }
    let count: i64 = sqlx::query_scalar("SELECT count(*) FROM workspaces WHERE owner_id = $1")
        .bind(user)
        .fetch_one(&state.db)
        .await?;
    if count >= MOST_OWNED {
        return Err(invalid("name", "workspace_limit", "You can have up to 20 organizations."));
    }
    let id = Uuid::now_v7();
    let mut change = state.db.begin().await?;
    sqlx::query("INSERT INTO workspaces (id, name, owner_id, invite) VALUES ($1, $2, $3, $4)")
        .bind(id)
        .bind(&name)
        .bind(user)
        .bind(random_token()?)
        .execute(&mut *change)
        .await?;
    sqlx::query("INSERT INTO workspace_members (workspace_id, user_id) VALUES ($1, $2)")
        .bind(id)
        .bind(user)
        .execute(&mut *change)
        .await?;
    change.commit().await?;
    let made = WorkspaceSummary { id, name, members: 1, videos: 0 };
    Ok((StatusCode::CREATED, Json(made)).into_response())
}

/// A workspace, its people and its videos, for its members.
#[utoipa::path(
    get,
    path = "/v1/workspaces/{id}",
    params(("id" = Uuid, Path)),
    responses(
        (status = 200, body = Workspace),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
    )
)]
pub async fn read_workspace(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<Response, ApiError> {
    let videos = access::workspace_videos(&state.db, id, user).await?;
    let (name, owner, invite): (String, Uuid, String) =
        sqlx::query_as("SELECT name, owner_id, invite FROM workspaces WHERE id = $1")
            .bind(id)
            .fetch_optional(&state.db)
            .await?
            .ok_or(ApiError::NotFound)?;
    let members = sqlx::query_as(
        "SELECT u.id, u.name, u.id = $2 AS owner, u.id = $3 AS you
         FROM workspace_members m JOIN users u ON u.id = m.user_id
         WHERE m.workspace_id = $1 ORDER BY u.id <> $2, m.joined_at",
    )
    .bind(id)
    .bind(owner)
    .bind(user)
    .fetch_all(&state.db)
    .await?;
    let invite = (owner == user).then_some(invite);
    Ok(fresh(Workspace { id, name, members, videos, invite }))
}

/// Delete a workspace. The videos stay with the people who made them.
#[utoipa::path(
    delete,
    path = "/v1/workspaces/{id}",
    params(("id" = Uuid, Path)),
    responses((status = 204), (status = 401, body = ErrorBody), (status = 404, body = ErrorBody))
)]
pub async fn delete_workspace(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    owned_by(&state.db, id, user).await?;
    sqlx::query("DELETE FROM workspaces WHERE id = $1").bind(id).execute(&state.db).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Make a new invite link. The old one stops working.
#[utoipa::path(
    post,
    path = "/v1/workspaces/{id}/invite",
    params(("id" = Uuid, Path)),
    responses(
        (status = 200, body = Invite),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
    )
)]
pub async fn new_invite(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<Json<Invite>, ApiError> {
    owned_by(&state.db, id, user).await?;
    let token = random_token()?;
    sqlx::query("UPDATE workspaces SET invite = $2 WHERE id = $1")
        .bind(id)
        .bind(&token)
        .execute(&state.db)
        .await?;
    Ok(Json(Invite { token }))
}

/// Leave a workspace, or remove someone from your own. Their videos leave with them.
#[utoipa::path(
    delete,
    path = "/v1/workspaces/{id}/members/{user}",
    params(("id" = Uuid, Path), ("user" = Uuid, Path)),
    responses(
        (status = 204),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
        (status = 422, body = ErrorBody),
    )
)]
pub async fn remove_member(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path((id, member)): Path<(Uuid, Uuid)>,
) -> Result<StatusCode, ApiError> {
    let owns = owned_by(&state.db, id, user).await.is_ok();
    if owns && member == user {
        let message = "You own this organization. Delete it instead.";
        return Err(invalid("member", "owner_stays", message));
    }
    if !owns && member != user {
        return Err(ApiError::NotFound);
    }
    let mut change = state.db.begin().await?;
    let gone =
        sqlx::query("DELETE FROM workspace_members WHERE workspace_id = $1 AND user_id = $2")
            .bind(id)
            .bind(member)
            .execute(&mut *change)
            .await?;
    if gone.rows_affected() == 0 {
        return Err(ApiError::NotFound);
    }
    sqlx::query("UPDATE videos SET workspace_id = NULL WHERE workspace_id = $1 AND owner_id = $2")
        .bind(id)
        .bind(member)
        .execute(&mut *change)
        .await?;
    // So that they aren't back in a project just because they join again.
    sqlx::query(
        "DELETE FROM project_people USING projects p
         WHERE p.id = project_id AND p.workspace_id = $1 AND user_id = $2",
    )
    .bind(id)
    .bind(member)
    .execute(&mut *change)
    .await?;
    sqlx::query(
        "UPDATE issues SET assignee_id = NULL FROM projects p
         WHERE p.id = project_id AND p.workspace_id = $1 AND assignee_id = $2 AND done_at IS NULL",
    )
    .bind(id)
    .bind(member)
    .execute(&mut *change)
    .await?;
    change.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

/// What an invite link is for.
#[utoipa::path(
    get,
    path = "/v1/invites/{token}",
    params(("token" = String, Path)),
    responses(
        (status = 200, body = Invitation),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
    )
)]
pub async fn read_invite(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(token): Path<String>,
) -> Result<Response, ApiError> {
    let (workspace_id, name, from, joined) = sqlx::query_as(
        "SELECT w.id, w.name, u.name,
             EXISTS (SELECT FROM workspace_members WHERE workspace_id = w.id AND user_id = $2)
         FROM workspaces w JOIN users u ON u.id = w.owner_id WHERE w.invite = $1",
    )
    .bind(token)
    .bind(user)
    .fetch_optional(&state.db)
    .await?
    .ok_or(ApiError::NotFound)?;
    Ok(fresh(Invitation { workspace_id, name, from, joined }))
}

/// Join with an invite link.
#[utoipa::path(
    post,
    path = "/v1/invites/{token}",
    params(("token" = String, Path)),
    responses(
        (status = 204),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
        (status = 422, body = ErrorBody),
    )
)]
pub async fn join_workspace(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(token): Path<String>,
) -> Result<StatusCode, ApiError> {
    let mut change = state.db.begin().await?;
    // Locked, so that people joining together are all counted.
    let id: Uuid = sqlx::query_scalar("SELECT id FROM workspaces WHERE invite = $1 FOR UPDATE")
        .bind(token)
        .fetch_optional(&mut *change)
        .await?
        .ok_or(ApiError::NotFound)?;
    sqlx::query(
        "INSERT INTO workspace_members (workspace_id, user_id) VALUES ($1, $2)
         ON CONFLICT DO NOTHING",
    )
    .bind(id)
    .bind(user)
    .execute(&mut *change)
    .await?;
    let count: i64 =
        sqlx::query_scalar("SELECT count(*) FROM workspace_members WHERE workspace_id = $1")
            .bind(id)
            .fetch_one(&mut *change)
            .await?;
    if count > MOST_MEMBERS {
        return Err(invalid("invite", "workspace_full", "This organization is full."));
    }
    change.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Put your video in a workspace you're in, or take it out.
#[utoipa::path(
    put,
    path = "/v1/videos/{id}/workspace",
    params(("id" = Uuid, Path)),
    request_body = Placement,
    responses(
        (status = 200, body = OwnVideo),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
    )
)]
pub async fn place_video(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
    ApiJson(input): ApiJson<Placement>,
) -> Result<Json<OwnVideo>, ApiError> {
    owned(&state.db, id, user).await?;
    // Checked in the same step, in case they're being removed right now.
    let placed = sqlx::query(
        "UPDATE videos SET workspace_id = $3 WHERE id = $1 AND owner_id = $2
         AND ($3::uuid IS NULL OR EXISTS (SELECT FROM workspace_members
                                          WHERE workspace_id = $3 AND user_id = $2 FOR SHARE))",
    )
    .bind(id)
    .bind(user)
    .bind(input.workspace_id)
    .execute(&state.db)
    .await?;
    if placed.rows_affected() == 0 {
        return Err(ApiError::NotFound);
    }
    Ok(Json(owned(&state.db, id, user).await?.into()))
}
