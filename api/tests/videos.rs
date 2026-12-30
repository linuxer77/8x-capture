mod common;

use axum::{
    Router,
    body::Body,
    http::{Method, Request, StatusCode, header},
};
use capture_api::{
    AppState,
    config::AiConfig,
    storage::Storage,
    videos::{self, Video},
};
use common::{
    PART, Reply, SITE, app_with, change, complete, create, details, get, mp4, path, person, post,
    ready_video, send, send_part, share, state_with, storage_config, upload,
};
use serde_json::{Value, json};
use sqlx::PgPool;
use time::{OffsetDateTime, format_description::well_known::Rfc3339};
use url::Url;

fn app(db: &PgPool) -> Router {
    app_with(db.clone(), &storage_config(), None)
}

async fn row(db: &PgPool, video: &Value) -> Video {
    sqlx::query_as("SELECT * FROM videos WHERE share_id = $1")
        .bind(video["share_id"].as_str().unwrap())
        .fetch_one(db)
        .await
        .unwrap()
}

#[sqlx::test]
async fn an_upload_resumes_and_arrives_intact(db: PgPool) {
    let app = app(&db);
    let priya = person(&app, "priya").await;
    let file = mp4(2 * PART + 12_345);
    let video = create(&app, &priya, file.len()).await;
    assert_eq!(video["status"], "uploading");

    send_part(&app, &priya, &video, &file, 2).await;
    let progress = get(&app, &path(&video, "/upload"), &priya).await.body;
    assert_eq!(progress["part_count"], 3);
    assert_eq!(progress["done"], json!([2]));
    let early = complete(&app, &priya, &video).await;
    assert_eq!(early.body["code"], "parts_missing");

    // People with the link can already see that it's on its way.
    let waiting = get(&app, &share(&video), "").await;
    assert_eq!(waiting.body["status"], "uploading");
    assert!(waiting.body["url"].is_null());

    send_part(&app, &priya, &video, &file, 1).await;
    send_part(&app, &priya, &video, &file, 3).await;
    let body = json!({ "poster_size": 5 });
    let links = post(&app, &path(&video, "/upload/links"), &priya, body).await.body;
    let http = reqwest::Client::new();
    let poster = vec![0xff, 0xd8, 0xff, 1, 2];
    let sent = http.put(links["poster"].as_str().unwrap()).body(poster.clone()).send().await;
    assert!(sent.unwrap().status().is_success());

    for _ in 0..2 {
        let done = complete(&app, &priya, &video).await;
        assert_eq!(done.status, StatusCode::OK);
        assert_eq!(done.body["status"], "ready");
        assert_eq!(done.body["has_poster"], true);
    }

    let shared = get(&app, &share(&video), "").await.body;
    let url = shared["url"].as_str().unwrap();
    assert!(url.contains("X-Amz-Expires=600"));
    let stored = http.get(url).send().await.unwrap();
    assert_eq!(stored.headers()[header::CONTENT_TYPE], "video/mp4");
    assert!(stored.bytes().await.unwrap() == file, "the stored file differs");
    let middle = http.get(url).header(header::RANGE, "bytes=9000000-9000009").send().await.unwrap();
    assert_eq!(middle.status().as_u16(), 206);
    assert_eq!(middle.bytes().await.unwrap(), file[9_000_000..9_000_010]);

    let image = get(&app, &format!("{}/poster", share(&video)), "").await;
    assert_eq!(image.status, StatusCode::SEE_OTHER);
    let image = http.get(image.location()).send().await.unwrap();
    assert_eq!(image.bytes().await.unwrap(), poster);

    let download = get(&app, &path(&video, "/download"), &priya).await;
    let download = http.get(download.location()).send().await.unwrap();
    let name = download.headers()[header::CONTENT_DISPOSITION].to_str().unwrap();
    assert!(name.contains("Login%20bug.mp4"), "{name}");
}

#[sqlx::test]
async fn links_only_accept_the_agreed_size(db: PgPool) {
    let app = app(&db);
    let priya = person(&app, "priya").await;
    let video = create(&app, &priya, 1000).await;
    let body = json!({ "parts": [1] });
    let links = post(&app, &path(&video, "/upload/links"), &priya, body).await.body;
    let url = links["parts"][0]["url"].as_str().unwrap();
    let bigger = reqwest::Client::new().put(url).body(vec![0; 1001]).send().await.unwrap();
    assert_eq!(bigger.status().as_u16(), 403);
    for parts in [json!([0]), json!([2])] {
        let reply =
            post(&app, &path(&video, "/upload/links"), &priya, json!({ "parts": parts })).await;
        assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);
    }
}

#[sqlx::test]
async fn a_text_file_is_refused_and_removed(db: PgPool) {
    let app = app(&db);
    let priya = person(&app, "priya").await;
    let file = b"just some text, renamed to .mp4".to_vec();
    let video = create(&app, &priya, file.len()).await;
    send_part(&app, &priya, &video, &file, 1).await;
    for _ in 0..2 {
        let reply = complete(&app, &priya, &video).await;
        assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);
        assert_eq!(reply.body["code"], "not_a_video");
    }
    assert_eq!(get(&app, &share(&video), "").await.status, StatusCode::NOT_FOUND);

    let state = state(&db);
    videos::clean_up(&state).await;
    let key = row(&db, &video).await.file_key();
    assert_eq!(state.storage.size(&key).await.unwrap(), None);
}

fn state(db: &PgPool) -> AppState {
    state_with(db.clone(), &storage_config(), None, AiConfig::default())
}

#[sqlx::test]
async fn only_the_right_people_can_watch(db: PgPool) {
    let app = app(&db);
    let (priya, sam) = (person(&app, "priya").await, person(&app, "sam").await);
    let video = upload(&app, &priya, &mp4(500)).await;
    let invented = get(&app, "/v1/share/AAAAAAAAAAAAAAAAAAAAAA", "").await;
    assert_eq!(invented.status, StatusCode::NOT_FOUND);

    for cookie in ["", &sam] {
        let shared = get(&app, &share(&video), cookie).await;
        assert_eq!(shared.status, StatusCode::OK);
        assert_eq!(shared.body["owner_name"], "priya");
        assert!(shared.body["own"].is_null());
        assert!(!shared.body.to_string().contains("example.com"));
    }

    let private = json!({ "visibility": "private" });
    let changed = change(&app, Method::PATCH, &path(&video, ""), &priya, private).await;
    assert_eq!(changed.body["visibility"], "private");
    for cookie in ["", &sam] {
        for rest in ["", "/poster"] {
            let hidden = get(&app, &format!("{}{rest}", share(&video)), cookie).await;
            assert_eq!(hidden.status, StatusCode::NOT_FOUND);
            assert_eq!(hidden.body, invented.body);
        }
    }
    let own = get(&app, &share(&video), &priya).await;
    assert_eq!(own.body["own"]["id"], video["id"]);

    let removed = change(&app, Method::DELETE, &path(&video, ""), &priya, Value::Null).await;
    assert_eq!(removed.status, StatusCode::NO_CONTENT);
    let gone = get(&app, &share(&video), &priya).await;
    assert_eq!((gone.status, gone.body), (invented.status, invented.body));
}

#[sqlx::test]
async fn other_people_cannot_touch_a_video(db: PgPool) {
    let app = app(&db);
    let (priya, sam) = (person(&app, "priya").await, person(&app, "sam").await);
    let video = create(&app, &priya, 500).await;
    let title = json!({ "title": "Mine now" });
    let parts = json!({ "parts": [1] });
    for (cookie, status) in [("", StatusCode::UNAUTHORIZED), (&sam, StatusCode::NOT_FOUND)] {
        let replies = [
            change(&app, Method::PATCH, &path(&video, ""), cookie, title.clone()).await,
            change(&app, Method::DELETE, &path(&video, ""), cookie, Value::Null).await,
            get(&app, &path(&video, "/upload"), cookie).await,
            get(&app, &path(&video, "/download"), cookie).await,
            post(&app, &path(&video, "/upload/links"), cookie, parts.clone()).await,
            post(&app, &path(&video, "/upload/complete"), cookie, Value::Null).await,
        ];
        for reply in replies {
            assert_eq!(reply.status, status);
        }
    }
    assert_eq!(get(&app, "/v1/videos", "").await.status, StatusCode::UNAUTHORIZED);
    assert_eq!(get(&app, "/v1/videos", &sam).await.body["videos"], json!([]));
    assert_eq!(row(&db, &video).await.title, "Login bug");
}

#[sqlx::test]
async fn viewers_can_download_only_when_the_owner_allows_it(db: PgPool) {
    let app = app(&db);
    let (priya, sam) = (person(&app, "priya").await, person(&app, "sam").await);
    let video = upload(&app, &priya, &mp4(500)).await;
    let file = format!("{}/download", share(&video));
    let set =
        async |body: Value| change(&app, Method::PATCH, &path(&video, ""), &priya, body).await;

    set(json!({ "visibility": "link" })).await;
    assert_eq!(get(&app, &share(&video), "").await.body["downloads_on"], false);
    for cookie in ["", &sam] {
        assert_eq!(get(&app, &file, cookie).await.status, StatusCode::NOT_FOUND);
    }
    assert_eq!(get(&app, &file, &priya).await.status, StatusCode::SEE_OTHER);

    assert_eq!(set(json!({ "downloads_on": true })).await.body["downloads_on"], true);
    // Renaming it later doesn't change the choice.
    set(json!({ "title": "Login bug" })).await;
    let saved = reqwest::get(get(&app, &file, "").await.location()).await.unwrap();
    let name = saved.headers()[header::CONTENT_DISPOSITION].to_str().unwrap().to_owned();
    assert!(name.starts_with("attachment") && name.contains("Login%20bug.mp4"), "{name}");

    // Allowing downloads never opens a video that someone can't watch.
    set(json!({ "visibility": "password", "password": "open sesame" })).await;
    assert_eq!(get(&app, &file, "").await.status, StatusCode::UNAUTHORIZED);
    set(json!({ "visibility": "private" })).await;
    assert_eq!(get(&app, &file, "").await.status, StatusCode::NOT_FOUND);
}

#[sqlx::test]
async fn deleting_removes_the_file(db: PgPool) {
    let app = app(&db);
    let priya = person(&app, "priya").await;
    let video = upload(&app, &priya, &mp4(500)).await;
    let key = row(&db, &video).await.file_key();
    let storage = Storage::new(&storage_config());
    assert_eq!(storage.size(&key).await.unwrap(), Some(500));

    // Storage is unreachable at first, so the file has to be tried again.
    let mut broken = storage_config();
    broken.secret_access_key = "wrong".into();
    let without_storage = app_with(db.clone(), &broken, None);
    let removed =
        change(&without_storage, Method::DELETE, &path(&video, ""), &priya, Value::Null).await;
    assert_eq!(removed.status, StatusCode::NO_CONTENT);
    assert_eq!(storage.size(&key).await.unwrap(), Some(500));

    sqlx::query("UPDATE file_deletions SET run_at = now()").execute(&db).await.unwrap();
    videos::clean_up(&state(&db)).await;
    assert_eq!(storage.size(&key).await.unwrap(), None);
    let left: i64 =
        sqlx::query_scalar("SELECT count(*) FROM file_deletions").fetch_one(&db).await.unwrap();
    assert_eq!(left, 0);
}

#[sqlx::test]
async fn deleting_during_an_upload_stops_it(db: PgPool) {
    let app = app(&db);
    let priya = person(&app, "priya").await;
    let file = mp4(500);
    let video = create(&app, &priya, file.len()).await;
    let body = json!({ "parts": [1] });
    let links = post(&app, &path(&video, "/upload/links"), &priya, body).await.body;
    change(&app, Method::DELETE, &path(&video, ""), &priya, Value::Null).await;
    let url = links["parts"][0]["url"].as_str().unwrap();
    let late = reqwest::Client::new().put(url).body(file).send().await.unwrap();
    assert_eq!(late.status().as_u16(), 404);
}

#[sqlx::test]
async fn abandoned_uploads_are_given_up(db: PgPool) {
    let app = app(&db);
    let priya = person(&app, "priya").await;
    let video = create(&app, &priya, 500).await;
    videos::clean_up(&state(&db)).await;
    assert_eq!(row(&db, &video).await.status, "uploading");
    sqlx::query("UPDATE videos SET created_at = now() - interval '8 days'")
        .execute(&db)
        .await
        .unwrap();
    videos::clean_up(&state(&db)).await;
    assert_eq!(row(&db, &video).await.status, "failed");
}

#[sqlx::test]
async fn limits_and_titles(db: PgPool) {
    let app = app(&db);
    let priya = person(&app, "priya").await;
    let try_with = async |field: &str, value: Value| {
        let mut input = details(500);
        input[field] = value;
        post(&app, "/v1/videos", &priya, input).await.body["code"].clone()
    };
    assert_eq!(try_with("title", json!("  ")).await, "title_missing");
    assert_eq!(try_with("title", json!("a".repeat(201))).await, "title_invalid");
    assert_eq!(try_with("duration_ms", json!(31 * 60 * 1000)).await, "video_too_long");
    assert_eq!(try_with("size", json!(0)).await, "video_invalid");
    assert_eq!(try_with("size", json!(2_000_000_001_i64)).await, "storage_full");
    assert_eq!(try_with("title", json!("日本語 🎬")).await, Value::Null);

    let owner = "(SELECT id FROM users)";
    sqlx::query(sqlx::AssertSqlSafe(format!(
        "INSERT INTO videos (id, owner_id, share_id, title, duration_ms, width, height, size)
         SELECT uuidv7(), {owner}, 'share-' || n, 'Video ' || n, 1000, 640, 360, 10
         FROM generate_series(1, 24) n"
    )))
    .execute(&db)
    .await
    .unwrap();
    assert_eq!(try_with("title", json!("One more")).await, "too_many_videos");

    let first = get(&app, "/v1/videos", &priya).await.body;
    assert_eq!(first["videos"].as_array().unwrap().len(), 24);
    let next = first["next"].as_str().unwrap();
    let last = get(&app, &format!("/v1/videos?cursor={next}"), &priya).await.body;
    assert_eq!(last["videos"].as_array().unwrap().len(), 1);
    assert_eq!(last["videos"][0]["title"], "日本語 🎬");
    assert!(last["next"].is_null());
}

#[sqlx::test]
async fn bookmarks_are_replaced_and_shared(db: PgPool) {
    let app = app(&db);
    let priya = person(&app, "priya").await;
    let sam = person(&app, "sam").await;
    let video = create(&app, &priya, 500).await;
    let put = |cookie: &str, marks: Value| {
        let (app, path, cookie) = (app.clone(), path(&video, "/bookmarks"), cookie.to_owned());
        async move {
            change(&app, Method::PUT, &path, &cookie, json!({ "bookmarks": marks })).await.status
        }
    };
    let bug = json!([{ "at_ms": 9000, "label": "bug", "note": " Total is wrong " },
                     { "at_ms": 100, "label": "decision" }]);
    assert_eq!(put(&priya, bug.clone()).await, StatusCode::NO_CONTENT);
    assert_eq!(put(&priya, bug).await, StatusCode::NO_CONTENT);
    let seen = get(&app, &share(&video), "").await.body["bookmarks"].clone();
    assert_eq!(
        seen,
        json!([{ "at_ms": 100, "label": "decision", "note": "" },
               { "at_ms": 9000, "label": "bug", "note": "Total is wrong" }])
    );
    assert_eq!(put(&sam, json!([])).await, StatusCode::NOT_FOUND);
    for wrong in [
        json!([{ "at_ms": 14_001, "label": "bug" }]),
        json!([{ "at_ms": -1, "label": "bug" }]),
        json!([{ "at_ms": 1, "label": "bug", "note": "x".repeat(501) }]),
    ] {
        assert_eq!(put(&priya, wrong).await, StatusCode::UNPROCESSABLE_ENTITY);
    }
    let kept = get(&app, &share(&video), "").await.body["bookmarks"].as_array().unwrap().len();
    assert_eq!(kept, 2);
    assert_eq!(put(&priya, json!([])).await, StatusCode::NO_CONTENT);
    assert_eq!(get(&app, &share(&video), "").await.body["bookmarks"], json!([]));
}

async fn unlock(app: &Router, video: &Value, password: &str) -> Reply {
    let body = json!({ "password": password });
    post(app, &format!("{}/unlock", share(video)), "", body).await
}

#[sqlx::test]
async fn a_password_hides_everything(db: PgPool) {
    let app = app(&db);
    let priya = person(&app, "priya").await;
    let video = ready_video(&app, &priya).await;
    let set =
        async |body: Value| change(&app, Method::PATCH, &path(&video, ""), &priya, body).await;

    assert_eq!(set(json!({ "visibility": "password" })).await.body["code"], "password_missing");
    let short = set(json!({ "visibility": "password", "password": "abc" })).await;
    assert_eq!(short.body["code"], "password_length");
    let done = set(json!({ "visibility": "password", "password": "open sesame" })).await;
    assert_eq!(done.body["visibility"], "password");
    assert!(!done.body.to_string().contains("argon2"));

    for what in ["", "/poster", "/notes"] {
        let locked = get(&app, &format!("{}{what}", share(&video)), "").await;
        assert_eq!(locked.status, StatusCode::UNAUTHORIZED);
        assert_eq!(locked.body["code"], "password_needed");
        assert!(!locked.body.to_string().contains("Login bug"));
    }
    assert_eq!(get(&app, &share(&video), &priya).await.status, StatusCode::OK);

    assert_eq!(unlock(&app, &video, "open sesame!").await.body["code"], "password_wrong");
    let opened = unlock(&app, &video, "open sesame").await;
    assert_eq!(opened.status, StatusCode::NO_CONTENT);
    let pass = opened.cookie(&format!("pass-{}", video["share_id"].as_str().unwrap()));
    assert_eq!(get(&app, &share(&video), &pass).await.body["title"], "Login bug");

    // A pass opens only its own video.
    let other = ready_video(&app, &priya).await;
    let body = json!({ "visibility": "password", "password": "open sesame" });
    change(&app, Method::PATCH, &path(&other, ""), &priya, body).await;
    let stolen =
        pass.replace(video["share_id"].as_str().unwrap(), other["share_id"].as_str().unwrap());
    assert_eq!(get(&app, &share(&other), &stolen).await.status, StatusCode::UNAUTHORIZED);

    // A rename keeps people in. A new password locks them out.
    set(json!({ "title": "Login bug, again" })).await;
    assert_eq!(get(&app, &share(&video), &pass).await.status, StatusCode::OK);
    set(json!({ "password": "another one" })).await;
    assert_eq!(get(&app, &share(&video), &pass).await.status, StatusCode::UNAUTHORIZED);

    set(json!({ "visibility": "link" })).await;
    assert_eq!(get(&app, &share(&video), "").await.status, StatusCode::OK);
    let left: i64 = sqlx::query_scalar(
        "SELECT (SELECT count(*) FROM passes) + count(password_hash) FROM videos WHERE share_id = $1",
    )
    .bind(video["share_id"].as_str().unwrap())
    .fetch_one(&db)
    .await
    .unwrap();
    assert_eq!(left, 0);
}

#[sqlx::test]
async fn passwords_cannot_be_guessed_forever(db: PgPool) {
    let app = app(&db);
    let priya = person(&app, "priya").await;
    let video = ready_video(&app, &priya).await;
    let body = json!({ "visibility": "password", "password": "open sesame" });
    change(&app, Method::PATCH, &path(&video, ""), &priya, body).await;
    let guess = async |address: &str, password: &str| {
        let request = Request::post(format!("{}/unlock", share(&video)))
            .header(header::ORIGIN, SITE)
            .header("x-test-address", address)
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(json!({ "password": password }).to_string()))
            .unwrap();
        send(&app, request).await.status.as_u16()
    };
    for _ in 0..10 {
        assert_eq!(guess("1.1.1.1", "wrong one").await, 422);
    }
    // Even the right one has to wait now, but only from there.
    assert_eq!(guess("1.1.1.1", "open sesame").await, 429);
    assert_eq!(guess("2.2.2.2", "open sesame").await, 204);
}

#[sqlx::test]
async fn an_expired_video_is_gone(db: PgPool) {
    let app = app(&db);
    let priya = person(&app, "priya").await;
    let video = ready_video(&app, &priya).await;
    let expiry = path(&video, "/expiry");
    let set = async |body: Value| change(&app, Method::PUT, &expiry, &priya, body).await;
    let now = OffsetDateTime::now_utc();
    let soon = |minutes: i64| (now + time::Duration::minutes(minutes)).format(&Rfc3339).unwrap();

    for bad in
        [json!({ "at": soon(-5) }), json!({ "at": soon(60 * 24 * 400) }), json!({ "hours": 0 })]
    {
        assert_eq!(set(bad).await.body["code"], "expiry_invalid");
    }
    assert!(set(json!({ "hours": 24 })).await.body["expires_at"].is_string());
    assert!(set(json!({})).await.body["expires_at"].is_null());

    // No link outlives the video.
    set(json!({ "at": soon(2) })).await;
    let shared = get(&app, &share(&video), "").await.body;
    let url = Url::parse(shared["url"].as_str().unwrap()).unwrap();
    let (_, seconds) = url.query_pairs().find(|(name, _)| name == "X-Amz-Expires").unwrap();
    assert!((100..=120).contains(&seconds.parse::<i32>().unwrap()), "{seconds}");
    assert!(reqwest::get(url.clone()).await.unwrap().status().is_success());

    sqlx::query("UPDATE videos SET expires_at = now()").execute(&db).await.unwrap();
    for cookie in ["", &priya] {
        assert_eq!(get(&app, &share(&video), cookie).await.status, StatusCode::NOT_FOUND);
    }
    assert_eq!(get(&app, &path(&video, "/download"), &priya).await.status, StatusCode::NOT_FOUND);
    assert_eq!(get(&app, "/v1/videos", &priya).await.body["videos"], json!([]));
    // Too late to extend it.
    assert_eq!(set(json!({ "hours": 24 })).await.status, StatusCode::NOT_FOUND);

    videos::clean_up(&state(&db)).await;
    assert_eq!(reqwest::get(url).await.unwrap().status(), 404, "the file is still there");
    let left: i64 = sqlx::query_scalar("SELECT count(*) FROM videos").fetch_one(&db).await.unwrap();
    assert_eq!(left, 0);
}
