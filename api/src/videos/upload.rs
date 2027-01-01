use std::{collections::BTreeMap, time::Duration};

use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use super::{OwnVideo, Video, Visibility, cleanup, new_share_id, owned, valid_title};
use crate::{
    AppState,
    auth::CurrentUser,
    error::{ApiError, ApiJson, ErrorBody},
};

/// Storage wants every part except the last to be the same size.
const PART_SIZE: i64 = 8 * 1024 * 1024;
const LINK_TTL: Duration = Duration::from_secs(30 * 60);
const MAX_VIDEOS: i64 = 25;
const MAX_BYTES: i64 = 2_000_000_000;
/// 30 minutes, and a little for rounding.
const MAX_DURATION_MS: i32 = 30 * 60 * 1000 + 5_000;
const MAX_POSTER: i64 = 1_000_000;

#[derive(Deserialize, ToSchema)]
pub struct NewVideo {
    pub title: String,
    pub visibility: Visibility,
    pub duration_ms: i32,
    pub width: i32,
    pub height: i32,
    /// Exact size of the finished file, in bytes.
    pub size: i64,
}

/// Start an upload. The link exists from this moment.
#[utoipa::path(
    post,
    path = "/v1/videos",
    request_body = NewVideo,
    responses(
        (status = 201, body = OwnVideo),
        (status = 401, body = ErrorBody),
        (status = 422, body = ErrorBody),
    )
)]
pub async fn create(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    ApiJson(input): ApiJson<NewVideo>,
) -> Result<(StatusCode, Json<OwnVideo>), ApiError> {
    let title = valid_title(&input.title)?;
    let sides = 16..=8192;
    if input.size < 1
        || input.duration_ms < 1
        || !sides.contains(&input.width)
        || !sides.contains(&input.height)
    {
        return Err(refused("video_invalid", "This doesn't look like a video."));
    }
    if matches!(input.visibility, Visibility::Password) {
        return Err(refused("password_later", "Share the video first, then set its password."));
    }
    if input.duration_ms > MAX_DURATION_MS {
        return Err(refused("video_too_long", "Videos can be up to 30 minutes long."));
    }

    let mut change = state.db.begin().await?;
    // One at a time per person, so two uploads can't both take the last space.
    sqlx::query("SELECT 1 FROM users WHERE id = $1 FOR UPDATE")
        .bind(user)
        .execute(&mut *change)
        .await?;
    let (count, bytes): (i64, i64) = sqlx::query_as(
        "SELECT count(*), coalesce(sum(size), 0)::bigint FROM videos
         WHERE owner_id = $1 AND status <> 'failed'",
    )
    .bind(user)
    .fetch_one(&mut *change)
    .await?;
    if count >= MAX_VIDEOS {
        return Err(refused(
            "too_many_videos",
            "You have 25 videos, which is the limit. Delete one to share another.",
        ));
    }
    if input.size > MAX_BYTES - bytes {
        return Err(refused(
            "storage_full",
            "This video doesn't fit in your 2 GB. Delete an older one to make room.",
        ));
    }

    let mut video: Video = sqlx::query_as(
        "INSERT INTO videos
             (id, owner_id, share_id, title, visibility, duration_ms, width, height, size)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *",
    )
    .bind(Uuid::now_v7())
    .bind(user)
    .bind(new_share_id()?)
    .bind(title)
    .bind(input.visibility.as_str())
    .bind(input.duration_ms)
    .bind(input.width)
    .bind(input.height)
    .bind(input.size)
    .fetch_one(&mut *change)
    .await?;
    let upload_id = state.storage.start_upload(&video.file_key(), "video/mp4").await?;
    sqlx::query("UPDATE videos SET upload_id = $2 WHERE id = $1")
        .bind(video.id)
        .bind(&upload_id)
        .execute(&mut *change)
        .await?;
    change.commit().await?;
    video.upload_id = Some(upload_id);
    Ok((StatusCode::CREATED, Json(video.into())))
}

fn refused(code: &'static str, message: &'static str) -> ApiError {
    ApiError::Invalid { field: "video", code, message }
}

fn part_count(size: i64) -> i32 {
    ((size + PART_SIZE - 1) / PART_SIZE) as i32
}

fn part_length(size: i64, number: i32) -> i64 {
    (size - PART_SIZE * i64::from(number - 1)).min(PART_SIZE)
}

#[derive(Serialize, ToSchema)]
pub struct UploadProgress {
    pub video: OwnVideo,
    pub part_size: i64,
    pub part_count: i32,
    /// Parts that storage already has. These never need sending again.
    pub done: Vec<i32>,
}

/// How far an upload got, according to storage.
#[utoipa::path(
    get,
    path = "/v1/videos/{id}/upload",
    params(("id" = Uuid, Path)),
    responses(
        (status = 200, body = UploadProgress),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
    )
)]
pub async fn progress(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<Json<UploadProgress>, ApiError> {
    let video = owned(&state.db, id, user).await?;
    let done = stored_parts(&state, &video).await?.unwrap_or_default().into_keys().collect();
    let (part_size, part_count) = (PART_SIZE, part_count(video.size));
    Ok(Json(UploadProgress { video: video.into(), part_size, part_count, done }))
}

/// Correctly sized parts with their tags, or `None` when storage has no
/// unfinished upload.
async fn stored_parts(
    state: &AppState,
    video: &Video,
) -> Result<Option<BTreeMap<i32, String>>, ApiError> {
    let Some(upload_id) = video.upload_id.as_deref().filter(|_| video.status == "uploading") else {
        return Ok(None);
    };
    let parts = state.storage.parts(&video.file_key(), upload_id).await?;
    Ok(parts.map(|parts| {
        parts
            .into_iter()
            .filter(|part| {
                (1..=part_count(video.size)).contains(&part.number)
                    && part.size == part_length(video.size, part.number)
            })
            .map(|part| (part.number, part.tag))
            .collect()
    }))
}

#[derive(Deserialize, ToSchema)]
pub struct LinksInput {
    /// Up to 16 part numbers, counted from 1.
    #[serde(default)]
    pub parts: Vec<i32>,
    /// Size in bytes of the preview image, to get a link for it too.
    pub poster_size: Option<i64>,
}

#[derive(Serialize, ToSchema)]
pub struct UploadLinks {
    pub parts: Vec<PartLink>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub poster: Option<String>,
}

#[derive(Serialize, ToSchema)]
pub struct PartLink {
    pub number: i32,
    pub url: String,
}

/// Short-lived links that send parts straight to storage.
#[utoipa::path(
    post,
    path = "/v1/videos/{id}/upload/links",
    params(("id" = Uuid, Path)),
    request_body = LinksInput,
    responses(
        (status = 200, body = UploadLinks),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
        (status = 422, body = ErrorBody),
    )
)]
pub async fn links(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
    ApiJson(input): ApiJson<LinksInput>,
) -> Result<Json<UploadLinks>, ApiError> {
    let video = owned(&state.db, id, user).await?;
    let upload_id = video
        .upload_id
        .as_deref()
        .filter(|_| video.status == "uploading")
        .ok_or_else(|| refused("upload_over", "This upload has already finished."))?;
    let known = 1..=part_count(video.size);
    if input.parts.len() > 16
        || input.parts.iter().any(|number| !known.contains(number))
        || input.poster_size.is_some_and(|size| !(1..=MAX_POSTER).contains(&size))
    {
        return Err(refused("part_invalid", "That isn't a part of this video."));
    }
    let mut parts = Vec::with_capacity(input.parts.len());
    for number in input.parts {
        let length = part_length(video.size, number);
        let key = video.file_key();
        let url = state.storage.signed_part(&key, upload_id, number, length, LINK_TTL).await?;
        parts.push(PartLink { number, url });
    }
    let poster = match input.poster_size {
        Some(size) => {
            Some(state.storage.signed_put(&video.poster_key(), Some(size), LINK_TTL).await?)
        }
        None => None,
    };
    Ok(Json(UploadLinks { parts, poster }))
}

/// Put the parts together and check the file. Safe to send twice.
#[utoipa::path(
    post,
    path = "/v1/videos/{id}/upload/complete",
    params(("id" = Uuid, Path)),
    responses(
        (status = 200, body = OwnVideo),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
        (status = 422, body = ErrorBody),
    )
)]
pub async fn complete(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<Json<OwnVideo>, ApiError> {
    let video = owned(&state.db, id, user).await?;
    match video.status.as_str() {
        "ready" => return Ok(Json(video.into())),
        "failed" => return Err(not_a_video()),
        _ => {}
    }
    let key = video.file_key();
    // No unfinished upload means an earlier attempt already joined the parts.
    if let Some(parts) = stored_parts(&state, &video).await? {
        if parts.len() != part_count(video.size) as usize {
            return Err(refused("parts_missing", "Some of this video hasn't arrived yet."));
        }
        let upload_id = video.upload_id.as_deref().unwrap_or_default();
        state.storage.finish_upload(&key, upload_id, parts).await?;
    }

    let right_size = state.storage.size(&key).await? == Some(video.size);
    if !right_size || !looks_like_mp4(&state.storage.beginning(&key, 4096).await?) {
        let mut change = state.db.begin().await?;
        sqlx::query("UPDATE videos SET status = 'failed', upload_id = NULL WHERE id = $1")
            .bind(video.id)
            .execute(&mut *change)
            .await?;
        cleanup::discard_files(&mut change, &video).await?;
        change.commit().await?;
        return Err(not_a_video());
    }
    // A missing preview image is no reason to refuse the video.
    let poster_size = state.storage.size(&video.poster_key()).await?;
    let has_poster = poster_size.is_some_and(|size| size <= MAX_POSTER)
        && state.storage.beginning(&video.poster_key(), 3).await? == [0xff, 0xd8, 0xff];

    let ready: Option<Video> = sqlx::query_as(
        "UPDATE videos SET status = 'ready', upload_id = NULL, has_poster = $2
         WHERE id = $1 RETURNING *, videos.in_issue",
    )
    .bind(video.id)
    .bind(has_poster)
    .fetch_optional(&state.db)
    .await?;
    let Some(ready) = ready else {
        // Deleted while the parts were being joined.
        let mut change = state.db.begin().await?;
        cleanup::discard_files(&mut change, &video).await?;
        change.commit().await?;
        return Err(ApiError::NotFound);
    };
    Ok(Json(ready.into()))
}

fn not_a_video() -> ApiError {
    refused("not_a_video", "The uploaded file isn't a video we can play.")
}

/// Our exports start with a type box and then the index, which is what lets a
/// player start before the whole file has arrived.
fn looks_like_mp4(start: &[u8]) -> bool {
    let kind = |at: usize| start.get(at + 4..at + 8);
    let Some(size) = start.first_chunk::<4>().map(|size| u32::from_be_bytes(*size) as usize) else {
        return false;
    };
    kind(0) == Some(b"ftyp") && (8..1024).contains(&size) && kind(size) == Some(b"moov")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parts_add_up() {
        for size in [1, PART_SIZE - 1, PART_SIZE, PART_SIZE + 1, 3 * PART_SIZE] {
            let total: i64 = (1..=part_count(size)).map(|n| part_length(size, n)).sum();
            assert_eq!(total, size);
        }
        assert_eq!(part_count(PART_SIZE), 1);
        assert_eq!(part_count(PART_SIZE + 1), 2);
    }

    #[test]
    fn mp4_check() {
        let good = b"\0\0\0\x10ftypisom\0\0\0\0\0\0\0\x08moov";
        assert!(looks_like_mp4(good));
        assert!(!looks_like_mp4(b"this is only text, renamed to .mp4"));
        assert!(!looks_like_mp4(b"\xff\xff\xff\xffftyp"));
        assert!(!looks_like_mp4(b""));
    }
}
