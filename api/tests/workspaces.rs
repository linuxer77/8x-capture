//! Workspaces, and what coding agents can read with a key.

mod common;

use axum::{
    Router,
    body::Body,
    http::{Method, Request, StatusCode},
};
use capture_api::config::AiConfig;
use common::{
    Reply, change, get, person, post, ready_video, send, share, state_with, storage_config,
};
use serde_json::{Value, json};
use sqlx::PgPool;

fn app(db: &PgPool) -> Router {
    let ai = AiConfig { deepgram: None, opendesign: None };
    capture_api::routes::router(state_with(db.clone(), &storage_config(), None, ai))
}

fn id(body: &Value) -> &str {
    body["id"].as_str().unwrap()
}

async fn set(app: &Router, method: Method, path: &str, cookie: &str, body: Value) -> StatusCode {
    change(app, method, path, cookie, body).await.status
}

#[sqlx::test]
async fn members_watch_what_is_put_in(db: PgPool) {
    let app = app(&db);
    let (priya, sam, eve) =
        (person(&app, "priya").await, person(&app, "sam").await, person(&app, "eve").await);
    let team = post(&app, "/v1/workspaces", &priya, json!({ "name": " Shop  team " })).await;
    assert_eq!((team.status, &team.body["name"]), (StatusCode::CREATED, &json!("Shop team")));
    let team = format!("/v1/workspaces/{}", id(&team.body));
    let team_id = json!({ "workspace_id": team.rsplit('/').next().unwrap() });
    let invite = get(&app, &team, &priya).await.body["invite"].as_str().unwrap().to_owned();
    let invite = format!("/v1/invites/{invite}");

    let video = ready_video(&app, &priya).await;
    let own = format!("/v1/videos/{}", id(&video));
    let place = format!("{own}/workspace");
    set(&app, Method::PATCH, &own, &priya, json!({ "visibility": "private" })).await;
    assert_eq!(set(&app, Method::PUT, &place, &priya, team_id.clone()).await, 200);

    // Nobody else until they join, and they can't put it there or see who's in it.
    for path in [&share(&video), &team] {
        assert_eq!(get(&app, path, &sam).await.status, 404);
    }
    assert_eq!(get(&app, &invite, "").await.status, 401);
    assert_eq!(get(&app, &invite, &sam).await.body["joined"], false);
    for _ in 0..2 {
        assert_eq!(post(&app, &invite, &sam, Value::Null).await.status, 204);
    }
    assert_eq!(get(&app, &share(&video), &sam).await.status, 200);
    assert_eq!(get(&app, &share(&video), &eve).await.status, 404);
    let seen = get(&app, &team, &sam).await.body;
    assert_eq!(seen["members"].as_array().unwrap().len(), 2);
    assert_eq!(seen["videos"][0]["owner_name"], "priya");
    assert!(seen["invite"].is_null(), "only the owner invites");

    // Members skip the password. Watching isn't owning.
    let locked = json!({ "visibility": "password", "password": "open sesame" });
    set(&app, Method::PATCH, &own, &priya, locked).await;
    assert_eq!(get(&app, &share(&video), &sam).await.status, 200);
    assert_eq!(get(&app, &share(&video), &eve).await.status, 401);
    set(&app, Method::PATCH, &own, &priya, json!({ "visibility": "private" })).await;
    assert_eq!(set(&app, Method::PUT, &place, &sam, json!({})).await, 404);
    assert_eq!(set(&app, Method::DELETE, &own, &sam, Value::Null).await, 404);
    assert_eq!(set(&app, Method::DELETE, &team, &sam, Value::Null).await, 404);

    // Only into a workspace you're in.
    let other = ready_video(&app, &eve).await;
    let into = format!("/v1/videos/{}/workspace", id(&other));
    assert_eq!(set(&app, Method::PUT, &into, &eve, team_id.clone()).await, 404);

    // Whoever leaves takes their videos along, and sees nothing more.
    let sams = ready_video(&app, &sam).await;
    let into = format!("/v1/videos/{}/workspace", id(&sams));
    assert_eq!(set(&app, Method::PUT, &into, &sam, team_id).await, 200);
    let seen = get(&app, &team, &sam).await.body;
    let you = seen["members"].as_array().unwrap().iter().find(|one| one["you"] == true).unwrap();
    let out = format!("{team}/members/{}", id(you));
    assert_eq!(set(&app, Method::DELETE, &out, &eve, Value::Null).await, 404);
    assert_eq!(set(&app, Method::DELETE, &out, &priya, Value::Null).await, 204);
    assert_eq!(get(&app, &share(&video), &sam).await.status, 404);
    assert_eq!(get(&app, &team, &priya).await.body["videos"].as_array().unwrap().len(), 1);

    // A new link stops the old one.
    assert_eq!(post(&app, &format!("{team}/invite"), &sam, Value::Null).await.status, 404);
    assert_eq!(post(&app, &format!("{team}/invite"), &priya, Value::Null).await.status, 200);
    assert_eq!(post(&app, &invite, &sam, Value::Null).await.status, 404);

    // Deleting it keeps the videos.
    assert_eq!(set(&app, Method::DELETE, &team, &priya, Value::Null).await, 204);
    assert_eq!(get(&app, &share(&video), &priya).await.status, 200);
}

async fn ask(app: &Router, key: &str, method: &str, params: Value) -> Reply {
    let body = json!({ "jsonrpc": "2.0", "id": 7, "method": method, "params": params });
    let request = Request::post("/v1/mcp")
        .header("content-type", "application/json")
        .header("authorization", format!("Bearer {key}"))
        .body(Body::from(body.to_string()))
        .unwrap();
    send(app, request).await
}

async fn tool(app: &Router, key: &str, name: &str, arguments: Value) -> (String, bool) {
    let reply = ask(app, key, "tools/call", json!({ "name": name, "arguments": arguments })).await;
    assert_eq!(reply.status, 200, "{}", reply.body);
    let result = &reply.body["result"];
    (result["content"][0]["text"].as_str().unwrap().to_owned(), result["isError"] == true)
}

#[sqlx::test]
async fn an_agent_reads_only_what_its_owner_can_watch(db: PgPool) {
    let app = app(&db);
    let (priya, eve) = (person(&app, "priya").await, person(&app, "eve").await);
    let made = post(&app, "/v1/agent-keys", &priya, json!({ "name": "Laptop" })).await;
    assert_eq!(made.status, 201);
    let key = made.body["key"].as_str().unwrap().to_owned();
    let video = ready_video(&app, &priya).await;
    let others = ready_video(&app, &eve).await;
    let hidden = format!("/v1/videos/{}", id(&others));
    set(&app, Method::PATCH, &hidden, &eve, json!({ "visibility": "private" })).await;

    // A cookie isn't a key.
    let with_cookie = Request::post("/v1/mcp")
        .header("content-type", "application/json")
        .header("cookie", &priya)
        .body(Body::from(json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/list" }).to_string()))
        .unwrap();
    assert_eq!(send(&app, with_cookie).await.status, 401);
    assert_eq!(ask(&app, "cap_wrong", "tools/list", json!({})).await.status, 401);

    let hello =
        ask(&app, &key, "initialize", json!({ "protocolVersion": "2025-06-18" })).await.body;
    assert_eq!(
        (&hello["id"], &hello["result"]["protocolVersion"]),
        (&json!(7), &json!("2025-06-18"))
    );
    let tools = ask(&app, &key, "tools/list", json!({})).await.body;
    assert_eq!(tools["result"]["tools"].as_array().unwrap().len(), 5);
    assert_eq!(ask(&app, &key, "nonsense", json!({})).await.body["error"]["code"], -32601);

    let share_id = video["share_id"].as_str().unwrap();
    let link = format!("{}/v/{share_id}", common::SITE);
    let given = json!({ "video": format!("{link}?t=3") });
    assert!(tool(&app, &key, "get_transcript", given.clone()).await.1, "nothing to read yet");
    for sql in [
        "INSERT INTO transcripts (video_id, status) SELECT id, 'ready' FROM videos",
        "INSERT INTO transcript_lines (video_id, start_ms, end_ms, text) SELECT id, 3200, 5000, 'The total is wrong.' FROM videos",
        r#"INSERT INTO plans (video_id, status, body) SELECT id, 'ready', '{"goal": "Zero.", "steps": [{"title": "Fix it", "detail": "", "evidence": [3200]}], "acceptance_checks": ["It says 0."], "open_questions": []}' FROM videos"#,
    ] {
        sqlx::query(sql).execute(&db).await.unwrap();
    }
    let (said, failed) = tool(&app, &key, "get_transcript", given.clone()).await;
    assert!(
        !failed && said.contains(&format!("- [00:03]({link}?t=3) The total is wrong.")),
        "{said}"
    );
    let (plan, _) = tool(&app, &key, "get_handoff", json!({ "video": share_id })).await;
    assert!(
        plan.contains("1. **Fix it**\n   Seen at [00:03]") && plan.contains("- [ ] It says 0."),
        "{plan}"
    );
    let line = json!({ "start_ms": 2000, "end_ms": 4000, "x": 0.1, "y": 0.1, "w": 0.5, "h": 0.03, "text": "TypeError in cart.ts", "words": [0.1, 0.2, 0.3] });
    let screen = json!({ "lines": [line] });
    let own = format!("/v1/videos/{}/screen", id(&video));
    assert!(tool(&app, &key, "get_screen_text", given.clone()).await.1, "nobody looked yet");
    let (all, _) = tool(&app, &key, "list_videos", json!({})).await;
    assert!(all.contains("transcript, handoff"));
    assert_eq!(set(&app, Method::PUT, &own, &eve, screen.clone()).await, 404);
    assert_eq!(set(&app, Method::PUT, &own, &priya, screen).await, 204);
    let (shown, _) = tool(&app, &key, "get_screen_text", given.clone()).await;
    assert!(shown.contains(&format!("[00:02]({link}?t=2):\nTypeError in cart.ts")), "{shown}");
    let (found, _) = tool(&app, &key, "list_videos", json!({ "search": "typeerror" })).await;
    assert!(found.contains("transcript, text on screen, handoff"), "{found}");
    let about = json!({ "at_ms": 3000, "kind": "text", "body": "Same here." });
    post(&app, &format!("{}/comments", share(&video)), &priya, about).await;
    assert!(tool(&app, &key, "get_comments", given).await.0.contains("priya: Same here."));

    let (all, _) = tool(&app, &key, "list_videos", json!({})).await;
    assert!(all.contains(share_id));
    let other = others["share_id"].as_str().unwrap();
    assert!(!all.contains(other));
    assert!(
        tool(&app, &key, "list_videos", json!({ "search": "TOTAL is" })).await.0.contains(share_id)
    );
    assert_eq!(
        tool(&app, &key, "list_videos", json!({ "search": "100%" })).await.0,
        "No videos found."
    );
    for name in ["get_screen_text", "get_transcript", "get_handoff", "get_comments"] {
        let (text, failed) = tool(&app, &key, name, json!({ "video": other })).await;
        assert!(failed && text.contains("no such video"), "{text}");
    }

    // The key itself is never shown again, and stops working once it's removed.
    let keys = get(&app, "/v1/agent-keys", &priya).await.body;
    assert!(!keys.to_string().contains(&key) && keys[0]["used_at"].is_string());
    let path = format!("/v1/agent-keys/{}", id(&keys[0]));
    assert_eq!(set(&app, Method::DELETE, &path, &eve, Value::Null).await, 404);
    assert_eq!(set(&app, Method::DELETE, &path, &priya, Value::Null).await, 204);
    assert_eq!(ask(&app, &key, "tools/list", json!({})).await.status, 401);
}
