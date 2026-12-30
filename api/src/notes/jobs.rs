use std::{sync::Arc, time::Duration};

use sqlx::{PgConnection, PgPool};
use tokio::sync::Semaphore;
use uuid::Uuid;

use super::{plan, transcript};
use crate::AppState;

const MOST_ATTEMPTS: i32 = 4;
const AT_ONCE: usize = 4;

/// Why a job didn't work.
pub enum Failure {
    /// Something temporary, so it's worth trying again.
    Again(String),
    /// Trying again would end the same way.
    Final(&'static str),
}

impl<E: std::error::Error> From<E> for Failure {
    fn from(error: E) -> Self {
        Self::Again(error.to_string())
    }
}

pub struct Job {
    pub video: Uuid,
    kind: String,
    attempts: i32,
}

impl Job {
    /// Lets go of the job, in the same change that saves its result. False when
    /// it was taken over or cancelled, and then the result must be dropped.
    pub async fn finish(&self, change: &mut PgConnection) -> Result<bool, sqlx::Error> {
        let done =
            sqlx::query("DELETE FROM jobs WHERE video_id = $1 AND kind = $2 AND attempts = $3")
                .bind(self.video)
                .bind(&self.kind)
                .bind(self.attempts)
                .execute(change)
                .await?;
        Ok(done.rows_affected() == 1)
    }
}

pub async fn add(change: &mut PgConnection, video: Uuid, kind: &str) -> Result<(), sqlx::Error> {
    sqlx::query("INSERT INTO jobs (video_id, kind) VALUES ($1, $2) ON CONFLICT DO NOTHING")
        .bind(video)
        .bind(kind)
        .execute(change)
        .await?;
    Ok(())
}

/// Taking a job also sets when to try it next, so a crash here loses nothing.
async fn take(db: &PgPool) -> Result<Option<Job>, sqlx::Error> {
    let taken: Option<(Uuid, String, i32)> = sqlx::query_as(
        "UPDATE jobs SET attempts = attempts + 1, run_at = now() + interval '10 minutes'
         WHERE (video_id, kind) IN (SELECT video_id, kind FROM jobs WHERE run_at <= now()
                                    ORDER BY run_at LIMIT 1 FOR UPDATE SKIP LOCKED)
         RETURNING video_id, kind, attempts",
    )
    .fetch_optional(db)
    .await?;
    Ok(taken.map(|(video, kind, attempts)| Job { video, kind, attempts }))
}

/// Does one job, if there is one.
pub async fn run_next(state: &AppState) -> Result<bool, sqlx::Error> {
    let Some(job) = take(&state.db).await? else { return Ok(false) };
    work(state, job).await?;
    Ok(true)
}

async fn work(state: &AppState, job: Job) -> Result<(), sqlx::Error> {
    let result = match job.kind.as_str() {
        "transcript" => transcript::work(state, &job).await,
        _ => plan::work(state, &job).await,
    };
    let reason = match result {
        Ok(()) => return Ok(()),
        Err(Failure::Again(reason)) if job.attempts < MOST_ATTEMPTS => {
            tracing::warn!(kind = job.kind, reason, "a job didn't work, will try again");
            sqlx::query(
                "UPDATE jobs SET run_at = now() + interval '5 seconds' * power(3, attempts - 1)
                 WHERE video_id = $1 AND kind = $2 AND attempts = $3",
            )
            .bind(job.video)
            .bind(&job.kind)
            .bind(job.attempts)
            .execute(&state.db)
            .await?;
            return Ok(());
        }
        Err(Failure::Again(reason)) => {
            tracing::error!(kind = job.kind, reason, "a job was given up on");
            "failed"
        }
        Err(Failure::Final(status)) => status,
    };
    let mut change = state.db.begin().await?;
    if job.finish(&mut change).await? {
        match job.kind.as_str() {
            "transcript" => transcript::give_up(&mut change, job.video, reason).await?,
            _ => plan::give_up(&mut change, job.video, reason).await?,
        }
        change.commit().await?;
    }
    Ok(())
}

pub async fn run(state: AppState) {
    // Whatever was being worked on when the server stopped starts again now.
    // If an old server is still finishing it, only one result is kept.
    if let Err(error) =
        sqlx::query("UPDATE jobs SET run_at = now() WHERE attempts > 0").execute(&state.db).await
    {
        tracing::error!(%error, "couldn't pick up unfinished jobs");
    }
    let places = Arc::new(Semaphore::new(AT_ONCE));
    loop {
        let place = places.clone().acquire_owned().await.expect("never closed");
        match take(&state.db).await {
            Ok(Some(job)) => {
                let state = state.clone();
                tokio::spawn(async move {
                    if let Err(error) = work(&state, job).await {
                        tracing::error!(%error, "a job couldn't be saved");
                    }
                    drop(place);
                });
            }
            Ok(None) => tokio::time::sleep(Duration::from_secs(1)).await,
            Err(error) => {
                tracing::error!(%error, "couldn't look for jobs");
                tokio::time::sleep(Duration::from_secs(5)).await;
            }
        }
    }
}
