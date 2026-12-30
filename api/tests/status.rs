use std::time::Duration;

use axum::{
    Router,
    body::Body,
    http::{Request, StatusCode},
};
use capture_api::{AppState, config::Config, routes, status, storage::Storage};
use http_body_util::BodyExt;
use serde_json::Value;
use sqlx::PgPool;
use tower::ServiceExt;
use uuid::Uuid;

fn config() -> Config {
    dotenvy::dotenv().ok();
    Config::from_env().expect("run ./dev once to create api/.env")
}

fn app(db: PgPool, storage: Storage) -> Router {
    routes::router(AppState { db, storage })
}

async fn get(app: &Router, path: &str) -> (StatusCode, String) {
    let request = Request::get(path).body(Body::empty()).unwrap();
    let response = app.clone().oneshot(request).await.unwrap();
    let status = response.status();
    let body = response.into_body().collect().await.unwrap().to_bytes();
    (status, String::from_utf8(body.to_vec()).unwrap())
}

#[sqlx::test]
async fn status_reads_the_database_and_storage(db: PgPool) {
    let app = app(db.clone(), Storage::new(&config().storage));

    for expected in [1, 2] {
        status::record_start(&db).await.unwrap();
        let (code, body) = get(&app, "/v1/status").await;
        let body: Value = serde_json::from_str(&body).unwrap();
        assert_eq!(code, StatusCode::OK);
        assert_eq!(body["starts"], expected);
        assert_eq!(body["database"], "ok");
        assert_eq!(body["storage"], "ok");
    }
    assert_eq!(get(&app, "/readyz").await.0, StatusCode::OK);
}

#[sqlx::test]
async fn broken_storage_is_reported(db: PgPool) {
    let mut storage = config().storage;
    storage.secret_access_key = "wrong".into();
    let app = app(db, Storage::new(&storage));

    let (code, body) = get(&app, "/v1/status").await;
    let body: Value = serde_json::from_str(&body).unwrap();
    assert_eq!(code, StatusCode::OK);
    assert_eq!(body["storage"], "down");
    assert_eq!(get(&app, "/readyz").await.0, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(get(&app, "/healthz").await.0, StatusCode::OK);
}

#[sqlx::test]
async fn broken_database_is_reported_without_details(db: PgPool) {
    let app = app(db.clone(), Storage::new(&config().storage));
    db.close().await;

    let (code, body) = get(&app, "/v1/status").await;
    let body: Value = serde_json::from_str(&body).unwrap();
    assert_eq!(code, StatusCode::INTERNAL_SERVER_ERROR);
    assert_eq!(body["code"], "internal");
    assert_eq!(get(&app, "/readyz").await.0, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(get(&app, "/healthz").await.0, StatusCode::OK);
}

#[sqlx::test]
async fn unknown_paths_return_json(db: PgPool) {
    let app = app(db, Storage::new(&config().storage));
    let (code, body) = get(&app, "/v1/nope").await;
    assert_eq!(code, StatusCode::NOT_FOUND);
    assert_eq!(serde_json::from_str::<Value>(&body).unwrap()["code"], "not_found");
}

#[tokio::test]
async fn signed_links_upload_only_what_they_were_signed_for() {
    let storage = Storage::new(&config().storage);
    let key = format!("test/{}.txt", Uuid::new_v4());
    let url = storage.signed_put(&key, Duration::from_secs(60)).await.unwrap();
    let http = reqwest::Client::new();

    let other_file = url.replace(&key, &format!("test/{}.txt", Uuid::new_v4()));
    let refused = http.put(other_file).body("x").send().await.unwrap();
    assert_eq!(refused.status().as_u16(), 403);
    assert_eq!(storage.size(&key).await.unwrap(), None);

    let accepted = http.put(url).body("hello").send().await.unwrap();
    assert!(accepted.status().is_success());
    assert!(accepted.headers().contains_key("etag"));
    assert_eq!(storage.size(&key).await.unwrap(), Some(5));

    storage.delete(&key).await.unwrap();
    assert_eq!(storage.size(&key).await.unwrap(), None);
}

#[tokio::test]
async fn signed_links_expire() {
    let storage = Storage::new(&config().storage);
    let key = format!("test/{}.txt", Uuid::new_v4());
    let url = storage.signed_put(&key, Duration::from_secs(1)).await.unwrap();
    tokio::time::sleep(Duration::from_millis(2500)).await;

    let response = reqwest::Client::new().put(url).body("late").send().await.unwrap();
    assert!(response.status().is_client_error());
    assert_eq!(storage.size(&key).await.unwrap(), None);
}
