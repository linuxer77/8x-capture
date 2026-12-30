use sha2::{Digest, Sha256};
use sqlx::PgPool;
use time::OffsetDateTime;

use crate::error::ApiError;

pub struct Limit {
    pub name: &'static str,
    pub max: i32,
    pub minutes: i32,
}

impl Limit {
    /// Counts one attempt, and fails once there have been too many.
    pub async fn hit(&self, db: &PgPool, who: &str) -> Result<(), ApiError> {
        let (hits, resets_at): (i32, OffsetDateTime) = sqlx::query_as(
            "INSERT INTO rate_limits AS r (key, hits, resets_at)
             VALUES ($1, 1, now() + make_interval(mins => $2))
             ON CONFLICT (key) DO UPDATE SET
                 hits = CASE WHEN r.resets_at <= now() THEN 1 ELSE r.hits + 1 END,
                 resets_at = CASE WHEN r.resets_at <= now() THEN excluded.resets_at ELSE r.resets_at END
             RETURNING hits, resets_at",
        )
        .bind(self.key(who))
        .bind(self.minutes)
        .fetch_one(db)
        .await?;
        if hits > self.max {
            let seconds = (resets_at - OffsetDateTime::now_utc()).whole_seconds().max(1);
            return Err(ApiError::TooManyAttempts { seconds });
        }
        Ok(())
    }

    pub async fn clear(&self, db: &PgPool, who: &str) -> Result<(), ApiError> {
        sqlx::query("DELETE FROM rate_limits WHERE key = $1 OR resets_at <= now()")
            .bind(self.key(who))
            .execute(db)
            .await?;
        Ok(())
    }

    fn key(&self, who: &str) -> Vec<u8> {
        Sha256::digest(format!("{}:{who}", self.name)).to_vec()
    }
}
