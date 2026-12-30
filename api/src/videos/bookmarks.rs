use axum::{
    extract::{Path, State},
    http::StatusCode,
};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{
    AppState,
    auth::CurrentUser,
    error::{ApiError, ApiJson, ErrorBody},
};

const MOST: usize = 200;
const LONGEST_NOTE: usize = 500;

#[derive(Serialize, Deserialize, ToSchema, Clone, Copy, sqlx::Type)]
#[serde(rename_all = "lowercase")]
#[sqlx(type_name = "text", rename_all = "lowercase")]
pub enum BookmarkLabel {
    Bug,
    Change,
    Decision,
}

impl BookmarkLabel {
    pub fn name(self) -> &'static str {
        match self {
            Self::Bug => "bug",
            Self::Change => "change",
            Self::Decision => "decision",
        }
    }
}

/// A moment the owner marked.
#[derive(Serialize, Deserialize, ToSchema, sqlx::FromRow)]
pub struct Bookmark {
    pub at_ms: i32,
    pub label: BookmarkLabel,
    #[serde(default)]
    pub note: String,
}

#[derive(Deserialize, ToSchema)]
pub struct Bookmarks {
    pub bookmarks: Vec<Bookmark>,
}

pub async fn of_video(db: &PgPool, video: Uuid) -> Result<Vec<Bookmark>, sqlx::Error> {
    sqlx::query_as(
        "SELECT at_ms, label, note FROM bookmarks WHERE video_id = $1 ORDER BY at_ms, id",
    )
    .bind(video)
    .fetch_all(db)
    .await
}

/// Replace all of a video's bookmarks.
#[utoipa::path(
    put,
    path = "/v1/videos/{id}/bookmarks",
    params(("id" = Uuid, Path)),
    request_body = Bookmarks,
    responses(
        (status = 204),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
        (status = 422, body = ErrorBody),
    )
)]
pub async fn replace(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
    ApiJson(input): ApiJson<Bookmarks>,
) -> Result<StatusCode, ApiError> {
    let mut change = state.db.begin().await?;
    // Locked, so two saves can't mix their bookmarks together.
    let length: i32 = sqlx::query_scalar(
        "SELECT duration_ms FROM videos WHERE id = $1 AND owner_id = $2 FOR UPDATE",
    )
    .bind(id)
    .bind(user)
    .fetch_optional(&mut *change)
    .await?
    .ok_or(ApiError::NotFound)?;
    let fits = |mark: &Bookmark| {
        (0..=length).contains(&mark.at_ms)
            && mark.note.chars().count() <= LONGEST_NOTE
            && !mark.note.contains('\0')
    };
    if input.bookmarks.len() > MOST || !input.bookmarks.iter().all(fits) {
        return Err(ApiError::Invalid {
            field: "bookmarks",
            code: "bookmarks_invalid",
            message: "Use up to 200 bookmarks inside the video, with notes of up to 500 characters.",
        });
    }
    sqlx::query("DELETE FROM bookmarks WHERE video_id = $1").bind(id).execute(&mut *change).await?;
    for mark in input.bookmarks {
        sqlx::query("INSERT INTO bookmarks (video_id, at_ms, label, note) VALUES ($1, $2, $3, $4)")
            .bind(id)
            .bind(mark.at_ms)
            .bind(mark.label)
            .bind(mark.note.trim())
            .execute(&mut *change)
            .await?;
    }
    change.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}
