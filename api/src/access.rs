//! The only place that decides who can watch a video.

use sqlx::PgPool;
use uuid::Uuid;

use crate::{error::ApiError, videos::Video};

/// The video behind a link, if this person may see it. Private, deleted and
/// invented links all give the same answer.
pub async fn watchable(
    db: &PgPool,
    share_id: &str,
    viewer: Option<Uuid>,
) -> Result<Video, ApiError> {
    let video: Video = sqlx::query_as("SELECT * FROM videos WHERE share_id = $1")
        .bind(share_id)
        .fetch_optional(db)
        .await?
        .ok_or(ApiError::NotFound)?;
    if can_watch(&video, viewer) { Ok(video) } else { Err(ApiError::NotFound) }
}

fn can_watch(video: &Video, viewer: Option<Uuid>) -> bool {
    viewer == Some(video.owner_id) || (video.visibility == "link" && video.status != "failed")
}
