use axum::{
    Json,
    extract::{Path, State},
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use serde::Serialize;
use time::OffsetDateTime;
use utoipa::ToSchema;

use super::{
    OwnVideo, VideoStatus,
    bookmarks::{self, Bookmark},
    send_file, status,
};
use crate::{
    AppState,
    access::{self, Visitor},
    error::{ApiError, ErrorBody},
};

#[derive(Serialize, ToSchema)]
pub struct SharedVideo {
    pub title: String,
    pub status: VideoStatus,
    pub owner_name: String,
    pub duration_ms: i32,
    pub width: i32,
    pub height: i32,
    pub has_poster: bool,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
    /// When it stops working and is deleted.
    #[serde(with = "time::serde::rfc3339::option", skip_serializing_if = "Option::is_none")]
    pub expires_at: Option<OffsetDateTime>,
    pub bookmarks: Vec<Bookmark>,
    /// Where to play it from, once it's ready. Works for 10 minutes.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
    /// Whether the owner lets people save it as a file.
    pub downloads_on: bool,
    /// Present when the person asking owns it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub own: Option<OwnVideo>,
}

/// A video, for anyone allowed to watch it.
#[utoipa::path(
    get,
    path = "/v1/share/{share_id}",
    params(("share_id" = String, Path)),
    responses((status = 200, body = SharedVideo), (status = 401, body = ErrorBody), (status = 404, body = ErrorBody))
)]
pub async fn watch(
    State(state): State<AppState>,
    visitor: Visitor,
    Path(share_id): Path<String>,
) -> Result<Response, ApiError> {
    let video = access::watchable(&state.db, &share_id, &visitor).await?;
    let owner_name = sqlx::query_scalar("SELECT name FROM users WHERE id = $1")
        .bind(video.owner_id)
        .fetch_one(&state.db)
        .await?;
    let url = match video.status.as_str() {
        "ready" => {
            Some(state.storage.signed_get(&video.file_key(), access::link_ttl(&video), None).await?)
        }
        _ => None,
    };
    let shared = SharedVideo {
        title: video.title.clone(),
        status: status(&video.status),
        owner_name,
        duration_ms: video.duration_ms,
        width: video.width,
        height: video.height,
        has_poster: video.has_poster,
        created_at: video.created_at,
        expires_at: video.expires_at,
        bookmarks: bookmarks::of_video(&state.db, video.id).await?,
        url,
        downloads_on: video.downloads_on,
        own: (visitor.user == Some(video.owner_id)).then(|| video.into()),
    };
    Ok(([(header::CACHE_CONTROL, "no-store")], Json(shared)).into_response())
}

/// The file itself, for anyone who can watch the video, if its owner allows that.
#[utoipa::path(
    get,
    path = "/v1/share/{share_id}/download",
    params(("share_id" = String, Path)),
    responses(
        (status = 303, description = "Goes to the file"),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
    )
)]
pub async fn save(
    State(state): State<AppState>,
    visitor: Visitor,
    Path(share_id): Path<String>,
) -> Result<Response, ApiError> {
    send_file(&state, &access::savable(&state.db, &share_id, &visitor).await?).await
}

/// The preview image, for anyone allowed to watch the video.
#[utoipa::path(
    get,
    path = "/v1/share/{share_id}/poster",
    params(("share_id" = String, Path)),
    responses(
        (status = 303, description = "Goes to the image"),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
    )
)]
pub async fn poster(
    State(state): State<AppState>,
    visitor: Visitor,
    Path(share_id): Path<String>,
) -> Result<Response, ApiError> {
    let video = access::watchable(&state.db, &share_id, &visitor).await?;
    if !video.has_poster {
        return Err(ApiError::NotFound);
    }
    let link =
        state.storage.signed_get(&video.poster_key(), access::link_ttl(&video), None).await?;
    let headers =
        [(header::LOCATION, link), (header::CACHE_CONTROL, "private, max-age=300".into())];
    Ok((StatusCode::SEE_OTHER, headers).into_response())
}
