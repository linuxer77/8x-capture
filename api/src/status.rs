use axum::{Json, extract::State, http::StatusCode};
use serde::Serialize;
use sqlx::PgPool;
use time::OffsetDateTime;
use utoipa::ToSchema;

use crate::{AppState, VERSION, error::ApiError};

#[derive(Serialize, ToSchema)]
pub struct Status {
    pub version: &'static str,
    pub database: Health,
    pub storage: Health,
    /// How many times the API has started since the database was created.
    pub starts: i64,
    #[serde(with = "time::serde::rfc3339")]
    pub started_at: OffsetDateTime,
}

#[derive(Serialize, ToSchema, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Health {
    Ok,
    Down,
}

pub async fn record_start(db: &PgPool) -> Result<(), sqlx::Error> {
    sqlx::query("INSERT INTO api_starts (version) VALUES ($1)")
        .bind(VERSION)
        .execute(db)
        .await
        .map(|_| ())
}

/// Current state of the API and everything it depends on.
#[utoipa::path(
    get,
    path = "/v1/status",
    responses(
        (status = 200, body = Status),
        (status = 500, description = "The database can't be reached", body = crate::error::ErrorBody),
    )
)]
pub async fn get_status(State(state): State<AppState>) -> Result<Json<Status>, ApiError> {
    let row: (i64, OffsetDateTime) =
        sqlx::query_as("SELECT count(*), coalesce(max(started_at), now()) FROM api_starts")
            .fetch_one(&state.db)
            .await?;
    Ok(Json(Status {
        version: VERSION,
        database: Health::Ok,
        storage: storage_health(&state).await,
        starts: row.0,
        started_at: row.1,
    }))
}

/// The process is running. Doesn't touch anything else, so that a database
/// outage doesn't make the host restart the API in a loop.
pub async fn healthz() -> &'static str {
    "ok"
}

pub async fn readyz(State(state): State<AppState>) -> (StatusCode, &'static str) {
    let database = sqlx::query("SELECT 1").execute(&state.db).await.is_ok();
    if database && storage_health(&state).await == Health::Ok {
        (StatusCode::OK, "ready")
    } else {
        (StatusCode::SERVICE_UNAVAILABLE, "not ready")
    }
}

async fn storage_health(state: &AppState) -> Health {
    match state.storage.check().await {
        Ok(()) => Health::Ok,
        Err(error) => {
            tracing::error!(%error, "storage check failed");
            Health::Down
        }
    }
}
