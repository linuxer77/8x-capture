use std::sync::Arc;

use axum::{
    Router,
    body::Body,
    http::{HeaderMap, Method, Request, StatusCode, header},
};
use capture_api::{
    AppState,
    auth::Auth,
    config::{AuthConfig, Config, GithubConfig, StorageConfig},
    routes,
    storage::Storage,
};
use http_body_util::BodyExt;
use serde_json::Value;
use sqlx::PgPool;
use tower::ServiceExt;

pub const SITE: &str = "http://localhost:3000";

pub fn storage_config() -> StorageConfig {
    dotenvy::dotenv().ok();
    Config::from_env().expect("run ./dev once to create api/.env").storage
}

pub fn app_with(db: PgPool, storage: &StorageConfig, github: Option<GithubConfig>) -> Router {
    let auth = AuthConfig {
        public_url: SITE.into(),
        client_ip_header: Some("x-test-address".into()),
        github,
    };
    let auth = Arc::new(Auth::new(auth).unwrap());
    routes::router(AppState { db, storage: Storage::new(storage), auth })
}

pub struct Reply {
    pub status: StatusCode,
    pub headers: HeaderMap,
    pub body: Value,
}

#[allow(dead_code)]
impl Reply {
    /// The session cookie as a browser would send it back.
    pub fn cookie(&self, name: &str) -> String {
        self.headers
            .get_all(header::SET_COOKIE)
            .iter()
            .filter_map(|value| value.to_str().ok()?.split(';').next())
            .find(|pair| pair.starts_with(&format!("{name}=")))
            .unwrap_or_else(|| panic!("no {name} cookie"))
            .to_owned()
    }

    pub fn location(&self) -> &str {
        self.headers[header::LOCATION].to_str().unwrap()
    }
}

pub async fn send(app: &Router, request: Request<Body>) -> Reply {
    let response = app.clone().oneshot(request).await.unwrap();
    let (parts, body) = response.into_parts();
    let bytes = body.collect().await.unwrap().to_bytes();
    let body = serde_json::from_slice(&bytes).unwrap_or(Value::Null);
    Reply { status: parts.status, headers: parts.headers, body }
}

pub async fn get(app: &Router, path: &str, cookie: &str) -> Reply {
    send(app, Request::get(path).header(header::COOKIE, cookie).body(Body::empty()).unwrap()).await
}

#[allow(dead_code)]
pub async fn post(app: &Router, path: &str, cookie: &str, body: Value) -> Reply {
    change(app, Method::POST, path, cookie, body).await
}

/// Any request that changes something, sent the way our own page would.
#[allow(dead_code)]
pub async fn change(app: &Router, method: Method, path: &str, cookie: &str, body: Value) -> Reply {
    let request = Request::builder()
        .method(method)
        .uri(path)
        .header(header::ORIGIN, SITE)
        .header(header::COOKIE, cookie)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(body.to_string()))
        .unwrap();
    send(app, request).await
}
