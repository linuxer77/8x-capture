//! What's written about a video: its transcript, and the plan made from it.
//! Both are only made when the owner asks.

mod ask;
pub mod jobs;
mod plan;
mod screen;
mod transcript;

use axum::{
    Json,
    extract::{Path, State},
    http::header,
    response::{IntoResponse, Response},
};
use serde::Serialize;
use sqlx::{PgConnection, PgPool};
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use crate::{
    AppState,
    access::{self, Visitor},
    config::AiConfig,
    error::{ApiError, ErrorBody},
    videos::bookmarks_of,
};
use plan::{Plan, PlanStatus};
use screen::ScreenLine;
use transcript::{Line, TranscriptStatus};

/// The outside services. Without a key, its feature isn't offered.
pub struct Ai {
    speech: Option<transcript::Speech>,
    planner: Option<plan::Planner>,
}

impl Ai {
    pub fn new(config: AiConfig) -> Result<Self, String> {
        Ok(Self {
            speech: config.deepgram.map(transcript::Speech::new).transpose()?,
            planner: config.opendesign.map(plan::Planner::new).transpose()?,
        })
    }
}

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(read_notes))
        .routes(routes!(transcript::prepare_transcript, transcript::remove_transcript))
        .routes(routes!(transcript::start_transcript))
        .routes(routes!(transcript::correct_transcript))
        .routes(routes!(ask::ask_video))
        .merge(screen::router())
        .routes(routes!(plan::start_plan, plan::save_plan, plan::remove_plan))
}

#[derive(Serialize, ToSchema)]
pub struct Notes {
    pub transcript: Option<TranscriptStatus>,
    pub lines: Vec<Line>,
    /// How many lines of text were read on screen. Missing if nobody looked.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub screen_lines: Option<i64>,
    pub plan: Option<PlanStatus>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub plan_body: Option<Plan>,
    /// Whether questions about it can be answered, for someone signed in.
    pub can_ask: bool,
    /// Present for the owner.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub offers: Option<Offers>,
}

/// What the owner can still ask for.
#[derive(Serialize, ToSchema)]
pub struct Offers {
    pub transcript: bool,
    pub plan: bool,
}

/// A video's transcript and plan, for anyone allowed to watch it.
#[utoipa::path(
    get,
    path = "/v1/share/{share_id}/notes",
    params(("share_id" = String, Path)),
    responses((status = 200, body = Notes), (status = 401, body = ErrorBody), (status = 404, body = ErrorBody))
)]
pub async fn read_notes(
    State(state): State<AppState>,
    visitor: Visitor,
    Path(share_id): Path<String>,
) -> Result<Response, ApiError> {
    let video = access::watchable(&state.db, &share_id, &visitor).await?;
    let own = visitor.user == Some(video.owner_id);
    let mut transcript = transcript::status(&state.db, video.id).await?;
    let (mut plan, plan_body) = plan::of_video(&state.db, video.id).await?;
    // Only the owner needs to know that something is on its way, or went wrong.
    if !own {
        transcript = transcript.filter(|status| matches!(status, TranscriptStatus::Ready));
        plan = plan.filter(|status| matches!(status, PlanStatus::Ready));
    }
    let lines = transcript::lines(&state.db, video.id).await?;
    let marked = bookmarks_of(&state.db, video.id).await?;
    let screen_lines = screen::count(&state.db, video.id).await?;
    let known = !lines.is_empty()
        || screen_lines.is_some_and(|count| count > 0)
        || marked.iter().any(|mark| !mark.note.is_empty());
    let notes = Notes {
        transcript,
        can_ask: known && state.ai.planner.is_some(),
        lines,
        screen_lines,
        plan,
        plan_body,
        offers: own.then(|| Offers {
            transcript: state.ai.speech.is_some(),
            plan: state.ai.planner.is_some(),
        }),
    };
    Ok(([(header::CACHE_CONTROL, "no-store")], Json(notes)).into_response())
}

pub async fn plan_of(db: &PgPool, video: Uuid) -> Result<Option<Plan>, sqlx::Error> {
    let (status, plan) = plan::of_video(db, video).await?;
    Ok(plan.filter(|_| matches!(status, Some(PlanStatus::Ready))))
}

pub async fn lines_of(db: &PgPool, video: Uuid) -> Result<Vec<Line>, sqlx::Error> {
    transcript::lines(db, video).await
}

pub async fn screen_of(db: &PgPool, video: Uuid) -> Result<Vec<ScreenLine>, sqlx::Error> {
    screen::lines(db, video).await
}

async fn owned(db: &PgPool, id: Uuid, owner: Uuid) -> Result<crate::videos::Video, ApiError> {
    let video = crate::videos::owned(db, id, owner).await?;
    if video.status == "ready" { Ok(video) } else { Err(ApiError::NotFound) }
}

/// Adds to what someone has used this month, unless that's over the limit.
async fn spend(
    change: &mut PgConnection,
    user: Uuid,
    transcript_ms: i64,
    plans: i32,
) -> Result<bool, sqlx::Error> {
    const MONTHLY_TRANSCRIPT_MS: i64 = 60 * 60 * 1000;
    const MONTHLY_PLANS: i32 = 10;
    let (used_ms, used_plans): (i64, i32) = sqlx::query_as(
        "INSERT INTO usage (user_id, month, transcript_ms, plans)
         VALUES ($1, date_trunc('month', now()), greatest(0, $2::bigint), greatest(0, $3::int))
         ON CONFLICT (user_id, month) DO UPDATE SET
             transcript_ms = greatest(0, usage.transcript_ms + $2),
             plans = greatest(0, usage.plans + $3)
         RETURNING transcript_ms, plans",
    )
    .bind(user)
    .bind(transcript_ms)
    .bind(plans)
    .fetch_one(change)
    .await?;
    Ok((transcript_ms <= 0 || used_ms <= MONTHLY_TRANSCRIPT_MS)
        && (plans <= 0 || used_plans <= MONTHLY_PLANS))
}
