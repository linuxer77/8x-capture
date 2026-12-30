#![allow(dead_code)]

use std::sync::Arc;

use axum::{
    Router,
    body::Body,
    http::{HeaderMap, Method, Request, StatusCode, header},
};
use capture_api::{
    AppState,
    auth::Auth,
    config::{AiConfig, AuthConfig, Config, GithubConfig, StorageConfig},
    notes::Ai,
    routes,
    storage::Storage,
};
use http_body_util::BodyExt;
use serde_json::{Value, json};
use sqlx::PgPool;
use tower::ServiceExt;

pub const SITE: &str = "http://localhost:3000";

pub fn storage_config() -> StorageConfig {
    dotenvy::dotenv().ok();
    Config::from_env().expect("run ./dev once to create api/.env").storage
}

pub fn app_with(db: PgPool, storage: &StorageConfig, github: Option<GithubConfig>) -> Router {
    routes::router(state_with(db, storage, github, AiConfig::default()))
}

pub fn state_with(
    db: PgPool,
    storage: &StorageConfig,
    github: Option<GithubConfig>,
    ai: AiConfig,
) -> AppState {
    let auth = AuthConfig {
        public_url: SITE.into(),
        client_ip_header: Some("x-test-address".into()),
        github,
    };
    let auth = Arc::new(Auth::new(auth).unwrap());
    AppState { db, storage: Storage::new(storage), auth, ai: Arc::new(Ai::new(ai).unwrap()) }
}

pub struct Reply {
    pub status: StatusCode,
    pub headers: HeaderMap,
    pub body: Value,
}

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

pub async fn post(app: &Router, path: &str, cookie: &str, body: Value) -> Reply {
    change(app, Method::POST, path, cookie, body).await
}

/// Any request that changes something, sent the way our own page would.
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

pub const PART: usize = 8 * 1024 * 1024;

pub async fn person(app: &Router, name: &str) -> String {
    let body = json!({ "name": name, "email": format!("{name}@example.com"), "password": "correct horse battery" });
    post(app, "/v1/auth/signup", "", body).await.cookie("session")
}

/// The first boxes of an MP4, then filler that differs from part to part.
pub fn mp4(size: usize) -> Vec<u8> {
    let mut file = b"\0\0\0\x10ftypisom\0\0\0\0\0\0\0\x08moov".to_vec();
    file.extend((file.len()..size).map(|at| (at / 1000) as u8));
    file.truncate(size);
    file
}

pub fn details(size: usize) -> Value {
    json!({ "title": "Login bug", "visibility": "link", "duration_ms": 14_000, "width": 1280, "height": 720, "size": size })
}

pub async fn create(app: &Router, cookie: &str, size: usize) -> Value {
    let reply = post(app, "/v1/videos", cookie, details(size)).await;
    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.body);
    reply.body
}

pub fn path(video: &Value, rest: &str) -> String {
    format!("/v1/videos/{}{rest}", video["id"].as_str().unwrap())
}

pub fn share(video: &Value) -> String {
    format!("/v1/share/{}", video["share_id"].as_str().unwrap())
}

pub async fn send_part(app: &Router, cookie: &str, video: &Value, file: &[u8], number: usize) {
    let body = json!({ "parts": [number] });
    let links = post(app, &path(video, "/upload/links"), cookie, body).await;
    let url = links.body["parts"][0]["url"].as_str().unwrap();
    let part = file.chunks(PART).nth(number - 1).unwrap().to_vec();
    let sent = reqwest::Client::new().put(url).body(part).send().await.unwrap();
    assert!(sent.status().is_success(), "{}", sent.status());
}

pub async fn complete(app: &Router, cookie: &str, video: &Value) -> Reply {
    post(app, &path(video, "/upload/complete"), cookie, Value::Null).await
}

pub async fn upload(app: &Router, cookie: &str, file: &[u8]) -> Value {
    let video = create(app, cookie, file.len()).await;
    for number in 1..=file.len().div_ceil(PART) {
        send_part(app, cookie, &video, file, number).await;
    }
    let done = complete(app, cookie, &video).await;
    assert_eq!(done.status, StatusCode::OK, "{}", done.body);
    done.body
}

/// A shared video, 14 seconds long.
pub async fn ready_video(app: &Router, cookie: &str) -> Value {
    upload(app, cookie, &mp4(500)).await
}
