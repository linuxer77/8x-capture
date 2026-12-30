mod common;

use axum::{
    Router,
    http::{Method, StatusCode},
};
use common::{
    Reply, app_with, change, get, path, person, post, ready_video, share, storage_config,
};
use serde_json::{Value, json};
use sqlx::PgPool;

fn app(db: &PgPool) -> Router {
    app_with(db.clone(), &storage_config(), None)
}

async fn say(app: &Router, video: &Value, cookie: &str, body: Value) -> Reply {
    post(app, &format!("{}/comments", share(video)), cookie, body).await
}

async fn read(app: &Router, video: &Value, cookie: &str) -> Value {
    get(app, &format!("{}/comments", share(video)), cookie).await.body
}

async fn delete(app: &Router, video: &Value, cookie: &str, comment: &Value) -> StatusCode {
    let path = format!("{}/comments/{}", share(video), comment["id"].as_str().unwrap());
    change(app, Method::DELETE, &path, cookie, Value::Null).await.status
}

#[sqlx::test]
async fn guests_and_the_owner_talk(db: PgPool) {
    let app = app(&db);
    let priya = person(&app, "priya").await;
    let video = ready_video(&app, &priya).await;

    let script = "<script>alert(1)</script>";
    let body = json!({ "at_ms": 9000, "kind": "text", "body": script, "name": " Sam " });
    let first = say(&app, &video, "", body).await;
    assert_eq!(first.status, StatusCode::CREATED, "{}", first.body);
    assert_eq!(first.body["author"], "Sam");
    assert_eq!(first.body["mine"], true);
    let sam = first.cookie("guest");
    let reply = json!({ "at_ms": 4000, "kind": "text", "body": "Thanks!" });
    let second = say(&app, &video, &priya, reply).await;
    assert_eq!(second.body["author"], "priya");

    // In the order of the video, exactly as written.
    let seen = read(&app, &video, &sam).await;
    assert_eq!(seen["on"], true);
    let [thanks, script_again] = seen["comments"].as_array().unwrap().as_slice() else { panic!() };
    assert_eq!(script_again["body"], script);
    assert_eq!((&thanks["by_owner"], &thanks["mine"]), (&json!(true), &json!(false)));
    assert_eq!((&script_again["by_owner"], &script_again["mine"]), (&json!(false), &json!(true)));

    // A guest removes only their own. The owner removes any.
    for stranger in ["", "guest=", "guest=made-up"] {
        assert_eq!(delete(&app, &video, stranger, script_again).await, StatusCode::NOT_FOUND);
    }
    assert_eq!(delete(&app, &video, &sam, thanks).await, StatusCode::NOT_FOUND);
    assert_eq!(delete(&app, &video, &sam, script_again).await, StatusCode::NO_CONTENT);
    let again = json!({ "at_ms": 0, "kind": "reaction", "body": "👍" });
    let reaction = say(&app, &video, &sam, again).await;
    assert_eq!(reaction.status, StatusCode::CREATED);
    assert!(reaction.body["author"].is_null());
    assert_eq!(delete(&app, &video, &priya, &reaction.body).await, StatusCode::NO_CONTENT);
}

#[sqlx::test]
async fn bad_comments_are_refused(db: PgPool) {
    let app = app(&db);
    let priya = person(&app, "priya").await;
    let video = ready_video(&app, &priya).await;
    let long = "a".repeat(2001);
    for (body, code) in [
        (json!({ "at_ms": 0, "kind": "text", "body": "Hi" }), "name_missing"),
        (json!({ "at_ms": 0, "kind": "text", "body": "  ", "name": "Sam" }), "comment_length"),
        (json!({ "at_ms": 0, "kind": "text", "body": long, "name": "Sam" }), "comment_length"),
        (json!({ "at_ms": 0, "kind": "reaction", "body": "Hi" }), "reaction_invalid"),
        (json!({ "at_ms": 14_001, "kind": "text", "body": "Hi", "name": "Sam" }), "moment_invalid"),
    ] {
        assert_eq!(say(&app, &video, "", body).await.body["code"], code);
    }

    let hello = json!({ "at_ms": 0, "kind": "text", "body": "Hi", "name": "Sam" });
    say(&app, &video, "", hello.clone()).await;
    let set =
        async |body: Value| change(&app, Method::PATCH, &path(&video, ""), &priya, body).await;
    set(json!({ "comments_on": false })).await;
    assert_eq!(say(&app, &video, "", hello.clone()).await.body["code"], "comments_off");
    assert_eq!(read(&app, &video, "").await, json!({ "on": false, "comments": [] }));
    assert_eq!(read(&app, &video, &priya).await["comments"].as_array().unwrap().len(), 1);

    set(json!({ "comments_on": true, "visibility": "private" })).await;
    assert_eq!(say(&app, &video, "", hello.clone()).await.status, StatusCode::NOT_FOUND);
    set(json!({ "visibility": "password", "password": "open sesame" })).await;
    assert_eq!(say(&app, &video, "", hello).await.status, StatusCode::UNAUTHORIZED);

    let last = async || {
        let body = json!({ "at_ms": 0, "kind": "reaction", "body": "👀" });
        say(&app, &video, &priya, body).await.status
    };
    for _ in 0..30 {
        assert_eq!(last().await, StatusCode::CREATED);
    }
    assert_eq!(last().await, StatusCode::TOO_MANY_REQUESTS);
}
