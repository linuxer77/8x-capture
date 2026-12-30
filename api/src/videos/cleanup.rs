use std::time::Duration;

use sqlx::PgConnection;

use super::Video;
use crate::AppState;

/// Queues a video's files for removal, in the same change that lets go of it.
pub async fn discard_files(change: &mut PgConnection, video: &Video) -> Result<(), sqlx::Error> {
    // An upload link may still be open for a while, so look again after it has
    // expired.
    let again = video.status == "uploading";
    sqlx::query(
        "INSERT INTO file_deletions (key, upload_id, run_at)
         SELECT f.key, f.upload_id, now() + late.wait
         FROM (VALUES ($1, $3), ($2, NULL), ($5, NULL)) AS f (key, upload_id),
              (VALUES (interval '0'), (interval '1 hour')) AS late (wait)
         WHERE $4 OR late.wait = interval '0'",
    )
    .bind(video.file_key())
    .bind(video.poster_key())
    .bind(&video.upload_id)
    .bind(again)
    .bind(video.audio_key())
    .execute(change)
    .await?;
    Ok(())
}

/// Queues one file for removal.
pub async fn discard_file(change: &mut PgConnection, key: &str) -> Result<(), sqlx::Error> {
    sqlx::query("INSERT INTO file_deletions (key) VALUES ($1)").bind(key).execute(change).await?;
    Ok(())
}

/// Removes files that are due and videos that have expired, and gives up on
/// uploads nobody finished.
pub async fn clean_up(state: &AppState) {
    if let Err(error) = try_clean_up(state).await {
        tracing::error!(%error, "clean-up stopped early");
    }
}

async fn try_clean_up(state: &AppState) -> Result<(), sqlx::Error> {
    let mut change = state.db.begin().await?;
    // Storage throws unfinished uploads away after 7 days.
    let abandoned: Vec<Video> = sqlx::query_as(
        "SELECT * FROM videos WHERE status = 'uploading' AND created_at < now() - interval '7 days'
         LIMIT 50 FOR UPDATE SKIP LOCKED",
    )
    .fetch_all(&mut *change)
    .await?;
    for video in &abandoned {
        discard_files(&mut change, video).await?;
        sqlx::query("UPDATE videos SET status = 'failed', upload_id = NULL WHERE id = $1")
            .bind(video.id)
            .execute(&mut *change)
            .await?;
    }
    // Everything written about them goes too.
    let expired: Vec<Video> = sqlx::query_as(
        "DELETE FROM videos WHERE id IN (SELECT id FROM videos WHERE expires_at <= now()
                                         LIMIT 50 FOR UPDATE SKIP LOCKED) RETURNING *",
    )
    .fetch_all(&mut *change)
    .await?;
    for video in &expired {
        discard_files(&mut change, video).await?;
    }
    // Sound that was sent, but never asked to be written down.
    sqlx::query(
        "WITH gone AS (DELETE FROM transcripts WHERE status = 'sending'
                           AND created_at < now() - interval '1 hour' RETURNING video_id)
         INSERT INTO file_deletions (key)
         SELECT 'videos/' || video_id || '/sound.webm' FROM gone",
    )
    .execute(&mut *change)
    .await?;
    change.commit().await?;

    // Taking a row also sets when to try it next, so a crash here loses nothing.
    let due: Vec<(i64, String, Option<String>)> = sqlx::query_as(
        "UPDATE file_deletions SET
             attempts = attempts + 1,
             run_at = now() + least(interval '30 seconds' * power(2, attempts), interval '6 hours')
         WHERE id IN (SELECT id FROM file_deletions WHERE run_at <= now()
                      ORDER BY run_at LIMIT 50 FOR UPDATE SKIP LOCKED)
         RETURNING id, key, upload_id",
    )
    .fetch_all(&state.db)
    .await?;
    for (id, key, upload_id) in due {
        let removed = async {
            if let Some(upload_id) = &upload_id {
                state.storage.abandon_upload(&key, upload_id).await?;
            }
            state.storage.delete(&key).await
        };
        match removed.await {
            Ok(()) => {
                sqlx::query("DELETE FROM file_deletions WHERE id = $1")
                    .bind(id)
                    .execute(&state.db)
                    .await?;
            }
            Err(error) => tracing::warn!(%error, "a file couldn't be deleted, will try again"),
        }
    }
    Ok(())
}

pub async fn run(state: AppState) {
    let mut tick = tokio::time::interval(Duration::from_secs(30));
    loop {
        tick.tick().await;
        clean_up(&state).await;
    }
}
