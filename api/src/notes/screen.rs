//! The text that was on screen. The owner's browser reads it from the shared
//! copy and sends only the words and where they were.

use std::collections::HashSet;

use axum::{
    Json,
    extract::{DefaultBodyLimit, Path, State},
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use super::owned;
use crate::{
    AppState,
    access::{self, Visitor},
    auth::CurrentUser,
    error::{ApiError, ApiJson, ErrorBody},
};

const MOST_LINES: usize = 4000;
const LONGEST_LINE: usize = 500;
/// What an AI is told about the screen, in letters. Shared out over the moments.
const MOST_TOLD: usize = 24_000;

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(save_screen, remove_screen))
        // A long video can have thousands of lines.
        .layer(DefaultBodyLimit::max(2 * 1024 * 1024))
        .routes(routes!(read_screen))
}

/// `x`, `y`, `w` and `h` are shares of the picture, from its top left corner.
#[derive(Serialize, Deserialize, ToSchema, sqlx::FromRow)]
pub struct ScreenLine {
    pub start_ms: i32,
    pub end_ms: i32,
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
    pub text: String,
    /// Where each word starts, from the left of the picture.
    pub words: Vec<f32>,
}

#[derive(Deserialize, ToSchema)]
pub struct Screen {
    pub lines: Vec<ScreenLine>,
}

pub async fn lines(db: &PgPool, video: Uuid) -> Result<Vec<ScreenLine>, sqlx::Error> {
    sqlx::query_as(
        "SELECT start_ms, end_ms, x, y, w, h, text, words FROM screen_lines WHERE video_id = $1
         ORDER BY start_ms, id",
    )
    .bind(video)
    .fetch_all(db)
    .await
}

/// How many lines were read, or nothing if it wasn't tried.
pub async fn count(db: &PgPool, video: Uuid) -> Result<Option<i64>, sqlx::Error> {
    sqlx::query_scalar(
        "SELECT (SELECT count(*) FROM screen_lines WHERE video_id = s.video_id)
         FROM screens s WHERE s.video_id = $1",
    )
    .bind(video)
    .fetch_optional(db)
    .await
}

/// What appeared on screen and when, each text once, short enough for an AI.
pub fn shown(lines: Vec<ScreenLine>) -> Vec<(i32, String)> {
    let mut before = HashSet::new();
    let mut moments: Vec<(i32, Vec<String>)> = Vec::new();
    for line in lines {
        let letters = line.text.chars().filter(|letter| letter.is_alphanumeric()).count();
        if letters < 2 || !before.insert(line.text.to_lowercase()) {
            continue;
        }
        match moments.last_mut() {
            Some((at, texts)) if *at == line.start_ms => texts.push(line.text),
            _ => moments.push((line.start_ms, vec![line.text])),
        }
    }
    let moments: Vec<_> = moments.into_iter().map(|(at, texts)| (at, texts.join("\n"))).collect();
    let each = share(moments.iter().map(|(_, text)| text.chars().count()).collect());
    moments.into_iter().map(|(at, text)| (at, text.chars().take(each).collect())).collect()
}

/// How many letters each moment may use. Short ones leave what they don't need to long ones.
fn share(mut sizes: Vec<usize>) -> usize {
    sizes.sort_unstable();
    let mut left = MOST_TOLD;
    for (index, size) in sizes.iter().enumerate() {
        let each = left / (sizes.len() - index);
        if *size > each {
            return each;
        }
        left -= size;
    }
    MOST_TOLD
}

/// The text on screen, for anyone allowed to watch the video.
#[utoipa::path(
    get,
    path = "/v1/share/{share_id}/screen",
    params(("share_id" = String, Path)),
    responses(
        (status = 200, body = Vec<ScreenLine>),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
    )
)]
pub async fn read_screen(
    State(state): State<AppState>,
    visitor: Visitor,
    Path(share_id): Path<String>,
) -> Result<Response, ApiError> {
    let video = access::watchable(&state.db, &share_id, &visitor).await?;
    let lines = lines(&state.db, video.id).await?;
    Ok(([(header::CACHE_CONTROL, "no-store")], Json(lines)).into_response())
}

/// Save what the owner's browser read on screen. It replaces what was there.
#[utoipa::path(
    put,
    path = "/v1/videos/{id}/screen",
    params(("id" = Uuid, Path)),
    request_body = Screen,
    responses(
        (status = 204),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
        (status = 422, body = ErrorBody),
    )
)]
pub async fn save_screen(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
    ApiJson(Screen { lines }): ApiJson<Screen>,
) -> Result<StatusCode, ApiError> {
    let video = owned(&state.db, id, user).await?;
    let fine = |line: &ScreenLine| {
        (0..=line.end_ms).contains(&line.start_ms)
            && line.end_ms <= video.duration_ms
            && [line.x, line.y, line.w, line.h]
                .iter()
                .chain(&line.words)
                .all(|share| (0.0..=1.0).contains(share))
            && line.words.len() == line.text.split(' ').count()
            && !line.text.trim().is_empty()
            && line.text.chars().count() <= LONGEST_LINE
            && !line.text.contains('\0')
    };
    if lines.len() > MOST_LINES || !lines.iter().all(fine) {
        return Err(ApiError::Invalid {
            field: "lines",
            code: "screen_invalid",
            message: "The text on screen couldn't be saved.",
        });
    }
    let mut change = state.db.begin().await?;
    // Locked, so two saves at once can't collide.
    sqlx::query("SELECT 1 FROM videos WHERE id = $1 FOR UPDATE")
        .bind(id)
        .fetch_optional(&mut *change)
        .await?
        .ok_or(ApiError::NotFound)?;
    sqlx::query("DELETE FROM screens WHERE video_id = $1").bind(id).execute(&mut *change).await?;
    sqlx::query("INSERT INTO screens (video_id) VALUES ($1)")
        .bind(id)
        .execute(&mut *change)
        .await?;
    sqlx::query(
        "INSERT INTO screen_lines (video_id, start_ms, end_ms, x, y, w, h, text, words)
         SELECT $1, * FROM jsonb_to_recordset($2) AS line (start_ms int, end_ms int, x real,
             y real, w real, h real, text text, words real[])",
    )
    .bind(id)
    .bind(sqlx::types::Json(&lines))
    .execute(&mut *change)
    .await?;
    change.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Remove the text that was read on screen.
#[utoipa::path(
    delete,
    path = "/v1/videos/{id}/screen",
    params(("id" = Uuid, Path)),
    responses((status = 204), (status = 401, body = ErrorBody), (status = 404, body = ErrorBody))
)]
pub async fn remove_screen(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    owned(&state.db, id, user).await?;
    sqlx::query("DELETE FROM screens WHERE video_id = $1").bind(id).execute(&state.db).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use super::{MOST_TOLD, share};

    #[test]
    fn long_screens_use_what_short_ones_leave() {
        let mut sizes = vec![20; 59];
        sizes.push(3_000);
        assert!(share(sizes) >= 3_000);
        assert!(share(vec![500; 600]) * 600 <= MOST_TOLD);
        assert_eq!(share(vec![]), MOST_TOLD);
    }
}
