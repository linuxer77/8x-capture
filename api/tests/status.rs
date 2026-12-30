mod common;

use std::time::Duration;

use axum::{Router, http::StatusCode};
use capture_api::{status, storage::Storage};
use common::{app_with, storage_config};
use sqlx::PgPool;
use uuid::Uuid;

fn app(db: PgPool) -> Router {
    app_with(db, &storage_config(), None)
}

async fn get(app: &Router, path: &str) -> common::Reply {
    common::get(app, path, "").await
}

#[sqlx::test]
async fn status_reads_the_database_and_storage(db: PgPool) {
    let app = app(db.clone());

    for expected in [1, 2] {
        status::record_start(&db).await.unwrap();
        let reply = get(&app, "/v1/status").await;
        assert_eq!(reply.status, StatusCode::OK);
        assert_eq!(reply.body["starts"], expected);
        assert_eq!(reply.body["database"], "ok");
        assert_eq!(reply.body["storage"], "ok");
    }
    assert_eq!(get(&app, "/readyz").await.status, StatusCode::OK);
}

#[sqlx::test]
async fn broken_storage_is_reported(db: PgPool) {
    let mut storage = storage_config();
    storage.secret_access_key = "wrong".into();
    let app = app_with(db, &storage, None);

    let reply = get(&app, "/v1/status").await;
    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(reply.body["storage"], "down");
    assert_eq!(get(&app, "/readyz").await.status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(get(&app, "/healthz").await.status, StatusCode::OK);
}

#[sqlx::test]
async fn broken_database_is_reported_without_details(db: PgPool) {
    let app = app(db.clone());
    db.close().await;

    let reply = get(&app, "/v1/status").await;
    assert_eq!(reply.status, StatusCode::INTERNAL_SERVER_ERROR);
    assert_eq!(reply.body["code"], "internal");
    assert_eq!(get(&app, "/readyz").await.status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(get(&app, "/healthz").await.status, StatusCode::OK);
}

#[sqlx::test]
async fn unknown_paths_return_json(db: PgPool) {
    let app = app(db);
    let reply = get(&app, "/v1/nope").await;
    assert_eq!(reply.status, StatusCode::NOT_FOUND);
    assert_eq!(reply.body["code"], "not_found");
}

#[tokio::test]
async fn signed_links_upload_only_what_they_were_signed_for() {
    let storage = Storage::new(&storage_config());
    let key = format!("test/{}.txt", Uuid::new_v4());
    let url = storage.signed_put(&key, None, Duration::from_secs(60)).await.unwrap();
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
    let storage = Storage::new(&storage_config());
    let key = format!("test/{}.txt", Uuid::new_v4());
    let url = storage.signed_put(&key, None, Duration::from_secs(1)).await.unwrap();
    tokio::time::sleep(Duration::from_millis(2500)).await;

    let response = reqwest::Client::new().put(url).body("late").send().await.unwrap();
    assert!(response.status().is_client_error());
    assert_eq!(storage.size(&key).await.unwrap(), None);
}
