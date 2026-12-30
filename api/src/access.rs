//! The only place that decides who can watch a video.

use std::time::Duration;

use axum::{
    extract::{FromRequestParts, Path, State},
    http::{HeaderMap, StatusCode, header, request::Parts},
    response::{AppendHeaders, IntoResponse, Response},
};
use serde::Deserialize;
use sqlx::PgPool;
use time::OffsetDateTime;
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{
    AppState,
    auth::{Limit, Viewer, hash_token, random_token, read_cookie},
    error::{ApiError, ApiJson, ErrorBody},
    videos::Video,
};

/// After a video is made private, a link someone already has works this long.
const LINK_TTL: Duration = Duration::from_secs(10 * 60);
const PASS_DAYS: i32 = 7;

const GUESSES_BY_ADDRESS: Limit = Limit { name: "video-password-address", max: 10, minutes: 15 };
/// For guesses from many addresses. High enough that a stranger can't easily
/// use it up for everyone else.
const GUESSES_BY_VIDEO: Limit = Limit { name: "video-password", max: 200, minutes: 60 };

/// Whoever is asking: signed in or not, with any passes they've been given.
pub struct Visitor {
    pub user: Option<Uuid>,
    pub headers: HeaderMap,
}

impl FromRequestParts<AppState> for Visitor {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, ApiError> {
        let Viewer(user) = Viewer::from_request_parts(parts, state).await?;
        Ok(Self { user, headers: parts.headers.clone() })
    }
}

/// The video behind a link, if this person may see it. Private, expired,
/// deleted and invented links all give the same answer.
pub async fn watchable(db: &PgPool, share_id: &str, visitor: &Visitor) -> Result<Video, ApiError> {
    let video = reachable(db, share_id, visitor.user).await?;
    let locked = video.visibility == "password" && visitor.user != Some(video.owner_id);
    if locked && !has_pass(db, &video, &visitor.headers).await? {
        return Err(ApiError::PasswordNeeded);
    }
    Ok(video)
}

/// The video behind a link, if this person may also save it as a file.
pub async fn savable(db: &PgPool, share_id: &str, visitor: &Visitor) -> Result<Video, ApiError> {
    let video = watchable(db, share_id, visitor).await?;
    let allowed = video.downloads_on || visitor.user == Some(video.owner_id);
    if allowed { Ok(video) } else { Err(ApiError::NotFound) }
}

/// Like `watchable`, but someone may still have to enter the password.
async fn reachable(db: &PgPool, share_id: &str, user: Option<Uuid>) -> Result<Video, ApiError> {
    let video: Video = sqlx::query_as(
        "SELECT * FROM videos WHERE share_id = $1 AND (expires_at IS NULL OR expires_at > now())",
    )
    .bind(share_id)
    .fetch_optional(db)
    .await?
    .ok_or(ApiError::NotFound)?;
    let open = matches!(video.visibility.as_str(), "link" | "password") && video.status != "failed";
    if open || user == Some(video.owner_id) { Ok(video) } else { Err(ApiError::NotFound) }
}

async fn has_pass(db: &PgPool, video: &Video, headers: &HeaderMap) -> Result<bool, sqlx::Error> {
    let Some(token) = read_cookie(headers, &pass_name(&video.share_id)) else { return Ok(false) };
    sqlx::query_scalar(
        "SELECT EXISTS (SELECT FROM passes
                        WHERE token_hash = $1 AND video_id = $2 AND expires_at > now())",
    )
    .bind(hash_token(token))
    .bind(video.id)
    .fetch_one(db)
    .await
}

fn pass_name(share_id: &str) -> String {
    format!("pass-{share_id}")
}

/// How long a link to this video's files may work: never past its expiry.
pub fn link_ttl(video: &Video) -> Duration {
    let left = video.expires_at.map(|at| at - OffsetDateTime::now_utc());
    let left = left.map(|left| left.whole_seconds().max(1).unsigned_abs());
    left.map_or(LINK_TTL, |seconds| LINK_TTL.min(Duration::from_secs(seconds)))
}

#[derive(Deserialize, ToSchema)]
pub struct UnlockInput {
    pub password: String,
}

/// Enter a video's password. Sets a cookie that opens it.
#[utoipa::path(
    post,
    path = "/v1/share/{share_id}/unlock",
    params(("share_id" = String, Path)),
    request_body = UnlockInput,
    responses(
        (status = 204),
        (status = 404, body = ErrorBody),
        (status = 422, body = ErrorBody),
        (status = 429, body = ErrorBody),
    )
)]
pub async fn unlock(
    State(state): State<AppState>,
    visitor: Visitor,
    Path(share_id): Path<String>,
    ApiJson(input): ApiJson<UnlockInput>,
) -> Result<Response, ApiError> {
    let video = reachable(&state.db, &share_id, visitor.user).await?;
    let hash = video.password_hash.filter(|_| video.visibility == "password");
    let Some(hash) = hash else { return Ok(StatusCode::NO_CONTENT.into_response()) };

    // Counted before checking, so guesses sent at the same time all count.
    if let Some(address) = state.auth.client_address(&visitor.headers) {
        GUESSES_BY_ADDRESS.hit(&state.db, &format!("{address} {share_id}")).await?;
    }
    GUESSES_BY_VIDEO.hit(&state.db, &share_id).await?;
    if !state.auth.password_matches(input.password, hash.clone()).await? {
        return Err(ApiError::Invalid {
            field: "password",
            code: "password_wrong",
            message: "That password isn't right.",
        });
    }

    sqlx::query("DELETE FROM passes WHERE expires_at <= now()").execute(&state.db).await?;
    let token = random_token()?;
    // Only if the password is still the one that was checked.
    let given = sqlx::query(
        "INSERT INTO passes (token_hash, video_id, expires_at)
         SELECT $1, id, now() + make_interval(days => $4) FROM videos
         WHERE id = $2 AND password_hash = $3 FOR SHARE",
    )
    .bind(hash_token(&token))
    .bind(video.id)
    .bind(hash)
    .bind(PASS_DAYS)
    .execute(&state.db)
    .await?;
    if given.rows_affected() == 0 {
        return Err(ApiError::PasswordNeeded);
    }
    let seconds = i64::from(PASS_DAYS) * 24 * 60 * 60;
    let cookie = state.auth.cookie(&pass_name(&share_id), &token, seconds);
    Ok((StatusCode::NO_CONTENT, AppendHeaders([(header::SET_COOKIE, cookie)])).into_response())
}
