//! Comments and reactions at a moment in a video, with or without an account.

use axum::{
    Json,
    extract::{Path, State},
    http::{HeaderMap, StatusCode, header},
    response::{AppendHeaders, IntoResponse, Response},
};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use crate::{
    AppState,
    access::{self, Visitor},
    auth::{Limit, hash_token, random_token, read_cookie},
    error::{ApiError, ApiJson, ErrorBody},
    videos::Video,
};

const LONGEST: usize = 2000;
const LONGEST_NAME: usize = 60;
const MOST_PER_VIDEO: i64 = 1000;
const REACTIONS: [&str; 5] = ["👍", "❤️", "😂", "🎉", "👀"];
const GUEST_COOKIE: &str = "guest";
const GUEST_SECONDS: i64 = 365 * 24 * 60 * 60;

const BY_PERSON: Limit = Limit { name: "comment-person", max: 30, minutes: 10 };
const BY_VIDEO: Limit = Limit { name: "comment-video", max: 300, minutes: 60 };

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new().routes(routes!(list_comments, add_comment)).routes(routes!(remove_comment))
}

#[derive(Clone, Copy, Serialize, Deserialize, ToSchema, sqlx::Type)]
#[serde(rename_all = "lowercase")]
#[sqlx(type_name = "text", rename_all = "lowercase")]
pub enum CommentKind {
    Text,
    Reaction,
}

#[derive(Serialize, ToSchema, sqlx::FromRow)]
pub struct Comment {
    pub id: Uuid,
    pub at_ms: i32,
    pub kind: CommentKind,
    /// Plain text, or one emoji.
    pub body: String,
    /// Missing for a guest who only reacted.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub author: Option<String>,
    /// Written by whoever owns the video.
    pub by_owner: bool,
    /// Written by the person asking.
    pub mine: bool,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
}

/// A video's comments as this person sees them: all of them, or only one.
async fn load(
    db: &PgPool,
    video: Uuid,
    user: Option<Uuid>,
    guest: Option<Vec<u8>>,
    only: Option<Uuid>,
) -> Result<Vec<Comment>, sqlx::Error> {
    sqlx::query_as(
        "SELECT c.id, c.at_ms, c.kind, c.body, coalesce(u.name, c.guest_name) AS author,
             coalesce(c.author_id = v.owner_id, false) AS by_owner,
             coalesce(c.author_id = $2, false) OR coalesce(c.guest_token = $3, false) AS mine,
             c.created_at
         FROM comments c JOIN videos v ON v.id = c.video_id LEFT JOIN users u ON u.id = c.author_id
         WHERE c.video_id = $1 AND ($4::uuid IS NULL OR c.id = $4)
         ORDER BY c.at_ms, c.id",
    )
    .bind(video)
    .bind(user)
    .bind(guest)
    .bind(only)
    .fetch_all(db)
    .await
}

/// What people wrote, without the reactions, for someone allowed to watch the video.
pub async fn written(db: &PgPool, video: &Video, user: Uuid) -> Result<Vec<Comment>, sqlx::Error> {
    if !video.comments_on && user != video.owner_id {
        return Ok(Vec::new());
    }
    let all = load(db, video.id, Some(user), None, None).await?;
    Ok(all.into_iter().filter(|comment| matches!(comment.kind, CommentKind::Text)).collect())
}

#[derive(Serialize, ToSchema)]
pub struct Comments {
    /// Whether new ones can be added.
    pub on: bool,
    pub comments: Vec<Comment>,
}

fn guest(headers: &HeaderMap) -> Option<Vec<u8>> {
    read_cookie(headers, GUEST_COOKIE).filter(|token| !token.is_empty()).map(hash_token)
}

/// What people said about a video, in the order of the video.
#[utoipa::path(
    get,
    path = "/v1/share/{share_id}/comments",
    params(("share_id" = String, Path)),
    responses(
        (status = 200, body = Comments),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
    )
)]
pub async fn list_comments(
    State(state): State<AppState>,
    visitor: Visitor,
    Path(share_id): Path<String>,
) -> Result<Response, ApiError> {
    let video = access::watchable(&state.db, &share_id, &visitor).await?;
    let comments = if video.comments_on || visitor.user == Some(video.owner_id) {
        load(&state.db, video.id, visitor.user, guest(&visitor.headers), None).await?
    } else {
        Vec::new()
    };
    let body = Json(Comments { on: video.comments_on, comments });
    Ok(([(header::CACHE_CONTROL, "no-store")], body).into_response())
}

#[derive(Deserialize, ToSchema)]
pub struct NewComment {
    pub at_ms: i32,
    pub kind: CommentKind,
    pub body: String,
    /// Needed to comment without an account.
    pub name: Option<String>,
}

fn invalid(field: &'static str, code: &'static str, message: &'static str) -> ApiError {
    ApiError::Invalid { field, code, message }
}

/// Comment or react at a moment.
#[utoipa::path(
    post,
    path = "/v1/share/{share_id}/comments",
    params(("share_id" = String, Path)),
    request_body = NewComment,
    responses(
        (status = 201, body = Comment),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
        (status = 422, body = ErrorBody),
        (status = 429, body = ErrorBody),
    )
)]
pub async fn add_comment(
    State(state): State<AppState>,
    visitor: Visitor,
    Path(share_id): Path<String>,
    ApiJson(input): ApiJson<NewComment>,
) -> Result<Response, ApiError> {
    let video = access::watchable(&state.db, &share_id, &visitor).await?;
    if !video.comments_on || video.status != "ready" {
        return Err(invalid("body", "comments_off", "Comments are turned off for this video."));
    }
    let body = input.body.trim();
    let name = input.name.as_deref().map(str::trim).filter(|name| !name.is_empty());
    match input.kind {
        CommentKind::Reaction if !REACTIONS.contains(&body) => {
            return Err(invalid("body", "reaction_invalid", "That reaction isn't available."));
        }
        CommentKind::Text => {
            if body.is_empty() || body.chars().count() > LONGEST || body.contains('\0') {
                let message = "Write between 1 and 2,000 characters.";
                return Err(invalid("body", "comment_length", message));
            }
            if visitor.user.is_none() && name.is_none() {
                return Err(invalid("name", "name_missing", "Enter your name."));
            }
        }
        CommentKind::Reaction => {}
    }
    if name.is_some_and(|name| {
        name.chars().count() > LONGEST_NAME || name.chars().any(char::is_control)
    }) {
        return Err(invalid("name", "name_invalid", "Use a name of up to 60 characters."));
    }
    if !(0..=video.duration_ms).contains(&input.at_ms) {
        return Err(invalid("at_ms", "moment_invalid", "That moment isn't in the video."));
    }

    let address = state.auth.client_address(&visitor.headers);
    if let Some(person) = visitor.user.map(|id| id.to_string()).or(address.map(str::to_owned)) {
        BY_PERSON.hit(&state.db, &person).await?;
    }
    BY_VIDEO.hit(&state.db, &share_id).await?;

    // Someone new gets a cookie, so that they can delete it again.
    let known = guest(&visitor.headers);
    let fresh =
        if visitor.user.is_none() && known.is_none() { Some(random_token()?) } else { None };
    let token = fresh.as_deref().map(hash_token).or(known);
    let id = Uuid::now_v7();
    let added = sqlx::query(
        "INSERT INTO comments (id, video_id, at_ms, kind, body, author_id, guest_name, guest_token)
         SELECT $1, $2, $3, $4, $5, $6, $7, $8
         WHERE (SELECT count(*) FROM comments WHERE video_id = $2) < $9",
    )
    .bind(id)
    .bind(video.id)
    .bind(input.at_ms)
    .bind(input.kind)
    .bind(body)
    .bind(visitor.user)
    .bind(if visitor.user.is_none() { name } else { None })
    .bind(if visitor.user.is_none() { token.clone() } else { None })
    .bind(MOST_PER_VIDEO)
    .execute(&state.db)
    .await?;
    if added.rows_affected() == 0 {
        return Err(invalid(
            "body",
            "too_many_comments",
            "This video has 1,000 comments, the most it can have.",
        ));
    }
    let comment = load(&state.db, video.id, visitor.user, token, Some(id)).await?.pop();
    let comment = comment.ok_or(ApiError::NotFound)?;
    let cookie = fresh
        .map(|token| (header::SET_COOKIE, state.auth.cookie(GUEST_COOKIE, &token, GUEST_SECONDS)));
    Ok((StatusCode::CREATED, AppendHeaders(cookie), Json(comment)).into_response())
}

/// Delete a comment: your own, or any on your video.
#[utoipa::path(
    delete,
    path = "/v1/share/{share_id}/comments/{id}",
    params(("share_id" = String, Path), ("id" = Uuid, Path)),
    responses(
        (status = 204),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
    )
)]
pub async fn remove_comment(
    State(state): State<AppState>,
    visitor: Visitor,
    Path((share_id, id)): Path<(String, Uuid)>,
) -> Result<StatusCode, ApiError> {
    let video = access::watchable(&state.db, &share_id, &visitor).await?;
    let removed = sqlx::query(
        "DELETE FROM comments WHERE id = $1 AND video_id = $2
         AND ($3 OR author_id = $4 OR guest_token = $5)",
    )
    .bind(id)
    .bind(video.id)
    .bind(visitor.user == Some(video.owner_id))
    .bind(visitor.user)
    .bind(guest(&visitor.headers))
    .execute(&state.db)
    .await?;
    if removed.rows_affected() == 0 { Err(ApiError::NotFound) } else { Ok(StatusCode::NO_CONTENT) }
}
