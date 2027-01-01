mod bookmarks;
mod cleanup;
mod share;
mod upload;

use axum::{
    Json,
    extract::{Path, Query, State},
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use base64::{Engine, prelude::BASE64_URL_SAFE_NO_PAD};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use utoipa::{IntoParams, ToSchema};
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use crate::{
    AppState, access,
    auth::CurrentUser,
    error::{ApiError, ApiJson, ErrorBody},
};
pub use bookmarks::{Bookmark, of_video as bookmarks_of};
pub use cleanup::{clean_up, discard_file, run as run_cleanup};

const PER_PAGE: i64 = 24;

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(list, upload::create))
        .routes(routes!(change, remove))
        .routes(routes!(set_expiry))
        .routes(routes!(download))
        .routes(routes!(upload::progress))
        .routes(routes!(upload::links))
        .routes(routes!(upload::complete))
        .routes(routes!(bookmarks::replace))
        .routes(routes!(share::watch))
        .routes(routes!(share::poster))
        .routes(routes!(share::save))
}

/// A row of the `videos` table.
#[derive(sqlx::FromRow)]
pub struct Video {
    pub id: Uuid,
    pub owner_id: Uuid,
    pub share_id: String,
    pub title: String,
    pub status: String,
    pub visibility: String,
    pub duration_ms: i32,
    pub width: i32,
    pub height: i32,
    pub size: i64,
    pub upload_id: Option<String>,
    pub has_poster: bool,
    pub created_at: OffsetDateTime,
    pub expires_at: Option<OffsetDateTime>,
    pub password_hash: Option<String>,
    pub comments_on: bool,
    pub downloads_on: bool,
    pub workspace_id: Option<Uuid>,
    /// Only known where it was asked for.
    #[sqlx(default)]
    pub in_issue: bool,
}

impl Video {
    pub fn file_key(&self) -> String {
        format!("videos/{}/video.mp4", self.id)
    }

    pub fn poster_key(&self) -> String {
        format!("videos/{}/poster.jpg", self.id)
    }

    /// Only there while a transcript is being made.
    pub fn audio_key(&self) -> String {
        format!("videos/{}/sound.webm", self.id)
    }
}

#[derive(Serialize, Deserialize, ToSchema, Clone, Copy)]
#[serde(rename_all = "lowercase")]
pub enum Visibility {
    /// Only the owner.
    Private,
    /// Anyone with the link.
    Link,
    /// Anyone with the link and the password.
    Password,
}

impl Visibility {
    fn as_str(self) -> &'static str {
        match self {
            Self::Private => "private",
            Self::Link => "link",
            Self::Password => "password",
        }
    }
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum VideoStatus {
    Uploading,
    Ready,
    Failed,
}

/// A video as its owner sees it.
#[derive(Serialize, ToSchema)]
pub struct OwnVideo {
    pub id: Uuid,
    pub share_id: String,
    pub title: String,
    pub status: VideoStatus,
    pub visibility: Visibility,
    pub duration_ms: i32,
    pub size: i64,
    pub has_poster: bool,
    /// Whether people who can watch it can also save it.
    pub downloads_on: bool,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
    /// When it stops working and is deleted.
    #[serde(with = "time::serde::rfc3339::option", skip_serializing_if = "Option::is_none")]
    pub expires_at: Option<OffsetDateTime>,
    /// Its members can watch it too.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub workspace_id: Option<Uuid>,
    /// Everyone in that issue's project can watch it too.
    pub in_issue: bool,
}

fn status(name: &str) -> VideoStatus {
    match name {
        "ready" => VideoStatus::Ready,
        "failed" => VideoStatus::Failed,
        _ => VideoStatus::Uploading,
    }
}

impl From<Video> for OwnVideo {
    fn from(video: Video) -> Self {
        Self {
            id: video.id,
            share_id: video.share_id,
            title: video.title,
            status: status(&video.status),
            visibility: match video.visibility.as_str() {
                "link" => Visibility::Link,
                "password" => Visibility::Password,
                _ => Visibility::Private,
            },
            duration_ms: video.duration_ms,
            size: video.size,
            has_poster: video.has_poster,
            downloads_on: video.downloads_on,
            created_at: video.created_at,
            expires_at: video.expires_at,
            workspace_id: video.workspace_id,
            in_issue: video.in_issue,
        }
    }
}

/// Someone else's video, or an expired one, looks exactly like one that doesn't exist.
pub async fn owned(db: &PgPool, id: Uuid, owner: Uuid) -> Result<Video, ApiError> {
    sqlx::query_as(
        "SELECT *, videos.in_issue FROM videos WHERE id = $1 AND owner_id = $2
         AND (expires_at IS NULL OR expires_at > now())",
    )
    .bind(id)
    .bind(owner)
    .fetch_optional(db)
    .await?
    .ok_or(ApiError::NotFound)
}

/// For work that isn't done on anyone's request.
pub async fn by_id(db: impl sqlx::PgExecutor<'_>, id: Uuid) -> Result<Video, sqlx::Error> {
    sqlx::query_as("SELECT *, videos.in_issue FROM videos WHERE id = $1")
        .bind(id)
        .fetch_one(db)
        .await
}

#[derive(Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct Page {
    /// `next` from the page before.
    cursor: Option<Uuid>,
}

#[derive(Serialize, ToSchema)]
pub struct VideoPage {
    pub videos: Vec<OwnVideo>,
    /// Send this back as `cursor` to get older ones. Missing on the last page.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub next: Option<Uuid>,
}

/// The signed-in person's videos, newest first.
#[utoipa::path(
    get,
    path = "/v1/videos",
    params(Page),
    responses((status = 200, body = VideoPage), (status = 401, body = ErrorBody))
)]
pub async fn list(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Query(page): Query<Page>,
) -> Result<Response, ApiError> {
    let mut videos: Vec<Video> = sqlx::query_as(
        "SELECT *, videos.in_issue FROM videos WHERE owner_id = $1 AND ($2::uuid IS NULL OR id < $2)
             AND (expires_at IS NULL OR expires_at > now())
         ORDER BY id DESC LIMIT $3",
    )
    .bind(user)
    .bind(page.cursor)
    .bind(PER_PAGE + 1)
    .fetch_all(&state.db)
    .await?;
    let more = videos.len() as i64 > PER_PAGE;
    videos.truncate(PER_PAGE as usize);
    let next = if more { videos.last().map(|video| video.id) } else { None };
    let videos = videos.into_iter().map(OwnVideo::from).collect();
    Ok(([(header::CACHE_CONTROL, "no-store")], Json(VideoPage { videos, next })).into_response())
}

#[derive(Deserialize, ToSchema)]
pub struct VideoChange {
    pub title: Option<String>,
    pub visibility: Option<Visibility>,
    /// Needed when `visibility` becomes `password`. A new one locks out
    /// everyone who used the old one.
    pub password: Option<String>,
    pub comments_on: Option<bool>,
    pub downloads_on: Option<bool>,
}

#[derive(Deserialize, ToSchema)]
pub struct ExpiryChange {
    /// That many hours from now.
    pub hours: Option<i32>,
    /// Or at this moment. With neither, it never expires.
    #[serde(default, with = "time::serde::rfc3339::option")]
    pub at: Option<OffsetDateTime>,
}

/// Rename a video, or change who can watch it.
#[utoipa::path(
    patch,
    path = "/v1/videos/{id}",
    params(("id" = Uuid, Path)),
    request_body = VideoChange,
    responses(
        (status = 200, body = OwnVideo),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
        (status = 422, body = ErrorBody),
    )
)]
pub async fn change(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
    ApiJson(input): ApiJson<VideoChange>,
) -> Result<Json<OwnVideo>, ApiError> {
    let title = input.title.as_deref().map(valid_title).transpose()?;
    let hash = match input.password {
        Some(password) => {
            if !(6..=128).contains(&password.chars().count()) {
                return Err(ApiError::Invalid {
                    field: "password",
                    code: "password_length",
                    message: "Use between 6 and 128 characters.",
                });
            }
            Some(state.auth.hash_password(password).await?)
        }
        None => None,
    };
    let mut change = state.db.begin().await?;
    let before: Video = sqlx::query_as(
        "SELECT *, videos.in_issue FROM videos WHERE id = $1 AND owner_id = $2
         AND (expires_at IS NULL OR expires_at > now()) FOR UPDATE",
    )
    .bind(id)
    .bind(user)
    .fetch_optional(&mut *change)
    .await?
    .ok_or(ApiError::NotFound)?;
    let visibility = match input.visibility {
        Some(visibility) => visibility.as_str(),
        None => &before.visibility,
    };
    let with_password = visibility == "password";
    if with_password && hash.is_none() && before.password_hash.is_none() {
        return Err(ApiError::Invalid {
            field: "password",
            code: "password_missing",
            message: "Enter a password.",
        });
    }
    if hash.is_some() || !with_password {
        sqlx::query("DELETE FROM passes WHERE video_id = $1")
            .bind(id)
            .execute(&mut *change)
            .await?;
    }
    let video: Video = sqlx::query_as(
        "UPDATE videos SET title = coalesce($2, title), visibility = $3,
             password_hash = CASE WHEN $3 = 'password' THEN coalesce($4, password_hash) END,
             comments_on = coalesce($5, comments_on),
             downloads_on = coalesce($6, downloads_on)
         WHERE id = $1 RETURNING *, videos.in_issue",
    )
    .bind(id)
    .bind(title)
    .bind(visibility)
    .bind(hash)
    .bind(input.comments_on)
    .bind(input.downloads_on)
    .fetch_one(&mut *change)
    .await?;
    change.commit().await?;
    Ok(Json(video.into()))
}

/// Set when a video stops working, or remove that. It's deleted then.
#[utoipa::path(
    put,
    path = "/v1/videos/{id}/expiry",
    params(("id" = Uuid, Path)),
    request_body = ExpiryChange,
    responses(
        (status = 200, body = OwnVideo),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
        (status = 422, body = ErrorBody),
    )
)]
pub async fn set_expiry(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
    ApiJson(input): ApiJson<ExpiryChange>,
) -> Result<Json<OwnVideo>, ApiError> {
    const YEAR: i32 = 366 * 24;
    let now = OffsetDateTime::now_utc();
    // Counted from the server's clock, because the browser's could be wrong.
    let hours = |hours: i32| now + time::Duration::hours(hours.into());
    let at = match input.hours {
        Some(number) => Some(hours(number.clamp(0, YEAR + 1))),
        None => input.at,
    };
    if at.is_some_and(|at| at < now + time::Duration::minutes(1) || at > hours(YEAR)) {
        return Err(ApiError::Invalid {
            field: "expiry",
            code: "expiry_invalid",
            message: "Choose a time between a minute and a year from now.",
        });
    }
    let video: Option<Video> = sqlx::query_as(
        "UPDATE videos SET expires_at = $3
         WHERE id = $1 AND owner_id = $2 AND (expires_at IS NULL OR expires_at > now())
         RETURNING *, videos.in_issue",
    )
    .bind(id)
    .bind(user)
    .bind(at)
    .fetch_optional(&state.db)
    .await?;
    Ok(Json(video.ok_or(ApiError::NotFound)?.into()))
}

/// Delete a video and its files.
#[utoipa::path(
    delete,
    path = "/v1/videos/{id}",
    params(("id" = Uuid, Path)),
    responses(
        (status = 204),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
    )
)]
pub async fn remove(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let mut change = state.db.begin().await?;
    let video: Video =
        sqlx::query_as("DELETE FROM videos WHERE id = $1 AND owner_id = $2 RETURNING *")
            .bind(id)
            .bind(user)
            .fetch_optional(&mut *change)
            .await?
            .ok_or(ApiError::NotFound)?;
    cleanup::discard_files(&mut change, &video).await?;
    change.commit().await?;
    // Tried right away; whatever fails is tried again later.
    clean_up(&state).await;
    Ok(StatusCode::NO_CONTENT)
}

/// The file itself, for its owner.
#[utoipa::path(
    get,
    path = "/v1/videos/{id}/download",
    params(("id" = Uuid, Path)),
    responses(
        (status = 303, description = "Goes to the file"),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
    )
)]
pub async fn download(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<Response, ApiError> {
    send_file(&state, &owned(&state.db, id, user).await?).await
}

/// Sends the browser to the file, to be saved and not played.
async fn send_file(state: &AppState, video: &Video) -> Result<Response, ApiError> {
    if video.status != "ready" {
        return Err(ApiError::NotFound);
    }
    let link = state
        .storage
        .signed_get(&video.file_key(), access::link_ttl(video), Some(&attachment(&video.title)))
        .await?;
    Ok((
        StatusCode::SEE_OTHER,
        [(header::LOCATION, link), (header::CACHE_CONTROL, "no-store".into())],
    )
        .into_response())
}

/// A download header with the title as the file name, in any script.
fn attachment(title: &str) -> String {
    let name: String =
        title.chars().map(|c| if r#"/\:*?"<>|"#.contains(c) { '-' } else { c }).take(100).collect();
    let encoded: String = format!("{name}.mp4")
        .bytes()
        .map(|byte| match byte {
            b'a'..=b'z' | b'A'..=b'Z' | b'0'..=b'9' | b'-' | b'.' | b'_' => {
                char::from(byte).to_string()
            }
            _ => format!("%{byte:02X}"),
        })
        .collect();
    format!("attachment; filename=\"video.mp4\"; filename*=UTF-8''{encoded}")
}

pub fn valid_title(title: &str) -> Result<String, ApiError> {
    let title = title.split_whitespace().collect::<Vec<_>>().join(" ");
    if title.is_empty() {
        return Err(ApiError::Invalid {
            field: "title",
            code: "title_missing",
            message: "Enter a title.",
        });
    }
    if title.chars().count() > 200 || title.chars().any(char::is_control) {
        return Err(ApiError::Invalid {
            field: "title",
            code: "title_invalid",
            message: "Use a title of up to 200 characters.",
        });
    }
    Ok(title)
}

fn new_share_id() -> Result<String, ApiError> {
    let mut bytes = [0; 16];
    getrandom::fill(&mut bytes).map_err(|error| ApiError::Internal(error.to_string()))?;
    Ok(BASE64_URL_SAFE_NO_PAD.encode(bytes))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn file_names_cannot_break_the_header() {
        let header = attachment("a\"b/ü");
        assert_eq!(header, "attachment; filename=\"video.mp4\"; filename*=UTF-8''a-b-%C3%BC.mp4");
        assert!(attachment(&"é".repeat(200)).is_ascii());
    }
}
