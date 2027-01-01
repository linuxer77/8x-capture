use std::time::Duration;

use axum::{
    Router,
    extract::DefaultBodyLimit,
    http::StatusCode,
    middleware,
    routing::{get, post},
};
use tower_http::{timeout::TimeoutLayer, trace::TraceLayer};
use utoipa::OpenApi;
use utoipa_axum::{router::OpenApiRouter, routes};

use crate::{
    AppState, access, agents, auth, comments, error::ApiError, issues, notes, projects, status,
    videos, workspaces,
};

#[derive(OpenApi)]
#[openapi(info(title = "8x Capture API"))]
struct ApiDoc;

fn documented() -> OpenApiRouter<AppState> {
    OpenApiRouter::with_openapi(ApiDoc::openapi())
        .routes(routes!(status::get_status))
        .merge(auth::router())
        .merge(videos::router())
        .merge(notes::router())
        .merge(comments::router())
        .merge(workspaces::router())
        .merge(projects::router())
        .merge(issues::router())
        .merge(agents::router())
        .routes(utoipa_axum::routes!(access::unlock))
}

/// The website's TypeScript types are generated from this.
pub fn openapi() -> utoipa::openapi::OpenApi {
    documented().into_openapi()
}

pub fn router(state: AppState) -> Router {
    let (api, _) = documented().split_for_parts();
    api.route("/healthz", get(status::healthz))
        .route("/readyz", get(status::readyz))
        .fallback(|| async { ApiError::NotFound })
        .layer(middleware::from_fn_with_state(state.clone(), auth::require_same_origin))
        // Agents aren't browsers. They send a key, and cookies don't count.
        .route("/v1/mcp", post(agents::mcp))
        // Every request is small JSON. Video goes straight to storage.
        .layer(DefaultBodyLimit::max(64 * 1024))
        .layer(TimeoutLayer::with_status_code(StatusCode::GATEWAY_TIMEOUT, Duration::from_secs(30)))
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}
