//! Projects and their issues: who can open them, and what happens to an issue.

mod common;

use axum::{
    Router,
    http::{Method, StatusCode},
};
use capture_api::config::AiConfig;
use common::{change, get, person, post, ready_video, share, state_with, storage_config};
use serde_json::{Value, json};
use sqlx::PgPool;

fn app(db: &PgPool) -> Router {
    let ai = AiConfig { deepgram: None, opendesign: None };
    capture_api::routes::router(state_with(db.clone(), &storage_config(), None, ai))
}

fn text(value: &Value) -> &str {
    value.as_str().unwrap()
}

async fn me(app: &Router, cookie: &str) -> Value {
    get(app, "/v1/auth/me", cookie).await.body["id"].clone()
}

/// A workspace of Harsh's that the others have joined. Returns its id.
async fn team(app: &Router, owner: &str, others: &[&str]) -> Value {
    let made = post(app, "/v1/workspaces", owner, json!({ "name": "8x" })).await.body["id"].clone();
    let path = format!("/v1/workspaces/{}", text(&made));
    let invite = format!("/v1/invites/{}", text(&get(app, &path, owner).await.body["invite"]));
    for other in others {
        assert_eq!(post(app, &invite, other, Value::Null).await.status, 204);
    }
    made
}

#[sqlx::test]
async fn an_issue_goes_from_report_to_proof(db: PgPool) {
    let app = app(&db);
    let (harsh, priya, eve) =
        (person(&app, "harsh").await, person(&app, "priya").await, person(&app, "eve").await);
    let workspace = team(&app, &harsh, &[&priya]).await;
    let new = json!({ "workspace_id": workspace, "name": "Product A", "areas": ["Frontend", "Backend"], "everyone": true });
    assert_eq!(post(&app, "/v1/projects", &eve, new.clone()).await.status, 404);
    let project = post(&app, "/v1/projects", &harsh, new).await;
    assert_eq!(project.status, StatusCode::CREATED);
    let path = format!("/v1/projects/{}", text(&project.body["slug"]));
    let issues = format!("{path}/issues");
    let (frontend, backend) = (&project.body["areas"][0]["id"], &project.body["areas"][1]["id"]);

    // The name comes from what was noted at the bug.
    let bug = ready_video(&app, &harsh).await;
    let own = format!("/v1/videos/{}", text(&bug["id"]));
    change(&app, Method::PATCH, &own, &harsh, json!({ "visibility": "private" })).await;
    let marks = json!({ "bookmarks": [
        { "at_ms": 1000, "label": "decision", "note": "Keep the old button" },
        { "at_ms": 3000, "label": "bug", "note": "Discount doesn't update" },
    ] });
    assert!(
        change(&app, Method::PUT, &format!("{own}/bookmarks"), &harsh, marks)
            .await
            .status
            .is_success()
    );
    assert_eq!(get(&app, &share(&bug), &priya).await.status, 404);
    let report = json!({ "area_id": frontend, "video_id": bug["id"], "assignee_id": me(&app, &priya).await });
    let made = post(&app, &issues, &harsh, report).await;
    assert_eq!(made.status, StatusCode::CREATED, "{}", made.body);
    assert_eq!(made.body["title"], "Discount doesn't update");
    assert_eq!((&made.body["number"], &made.body["assignee_name"]), (&json!(1), &json!("priya")));

    let mine = get(&app, "/v1/videos", &harsh).await.body;
    assert_eq!(mine["videos"][0]["in_issue"], true, "the owner is told who can watch");

    // The private video opens for the project, and for nobody else.
    assert_eq!(get(&app, &share(&bug), &priya).await.status, 200);
    assert_eq!(get(&app, &share(&bug), &eve).await.status, 404);
    let one = format!("{issues}/1");
    for hidden in [&path, &issues, &one] {
        assert_eq!(get(&app, hidden, &eve).await.status, 404);
        assert_eq!(get(&app, hidden, "").await.status, 401);
    }
    let waiting = get(&app, "/v1/issues", &priya).await.body;
    assert_eq!(waiting[0]["title"], "Discount doesn't update");
    assert_eq!(get(&app, "/v1/issues", &harsh).await.body, json!([]));

    // A comment at a moment, another area, and then the proof, in order.
    let events = format!("{one}/events");
    let comment = json!({ "kind": "comment", "body": "Seen it", "at_ms": 3000 });
    assert_eq!(post(&app, &events, &priya, comment).await.status, 200);
    assert_eq!(
        post(&app, &events, &priya, json!({ "kind": "comment", "body": " " })).await.status,
        422
    );
    change(&app, Method::PATCH, &one, &priya, json!({ "area_id": backend })).await;
    let borrowed = json!({ "kind": "completed", "video_id": bug["id"] });
    assert_eq!(post(&app, &events, &priya, borrowed).await.status, 404, "only your own video");
    let fix = ready_video(&app, &priya).await;
    let proof = json!({ "kind": "completed", "body": "Fixed", "video_id": fix["id"] });
    let done = post(&app, &events, &priya, proof).await.body;
    assert_eq!((&done["done"], &done["area_name"]), (&json!(true), &json!("Backend")));
    let kinds: Vec<_> =
        done["events"].as_array().unwrap().iter().map(|event| text(&event["kind"])).collect();
    assert_eq!(kinds, ["assigned", "comment", "moved", "completed"]);
    assert_eq!(done["events"][3]["share_id"], fix["share_id"]);
    assert_eq!(get(&app, "/v1/issues", &priya).await.body, json!([]));

    // Completing it twice says nothing new.
    let again = post(&app, &events, &harsh, json!({ "kind": "completed" })).await.body;
    assert_eq!(again["events"].as_array().unwrap().len(), 4);
    let opened = post(&app, &events, &harsh, json!({ "kind": "reopened" })).await.body;
    assert_eq!(opened["done"], false);

    // Only your own words, and only whoever reported it or manages the project.
    let words = format!("{events}/{}", text(&done["events"][1]["id"]));
    assert_eq!(change(&app, Method::DELETE, &words, &harsh, Value::Null).await.status, 404);
    assert_eq!(change(&app, Method::DELETE, &words, &priya, Value::Null).await.status, 204);
    assert_eq!(change(&app, Method::DELETE, &one, &priya, Value::Null).await.status, 404);
    assert_eq!(change(&app, Method::DELETE, &one, &harsh, Value::Null).await.status, 204);
    assert_eq!(get(&app, &share(&bug), &priya).await.status, 404, "it left with the issue");
}

#[sqlx::test]
async fn a_project_can_be_for_chosen_people(db: PgPool) {
    let app = app(&db);
    let (harsh, priya, sam) =
        (person(&app, "harsh").await, person(&app, "priya").await, person(&app, "sam").await);
    let workspace = team(&app, &harsh, &[&priya, &sam]).await;
    let (priyas, sams) = (me(&app, &priya).await, me(&app, &sam).await);
    let new = json!({ "workspace_id": workspace, "name": "Secret", "areas": ["API"], "everyone": false, "people": [priyas] });
    let project = post(&app, "/v1/projects", &harsh, new).await.body;
    let path = format!("/v1/projects/{}", text(&project["slug"]));
    let area = &project["areas"][0];
    assert_eq!(get(&app, &path, &priya).await.status, 200);
    assert_eq!(get(&app, &path, &sam).await.status, 404);
    assert_eq!(get(&app, "/v1/projects", &sam).await.body, json!([]));

    // Someone who can't open it can't be given its issues.
    let issue = json!({ "title": "Slow", "area_id": area["id"], "assignee_id": sams });
    assert_eq!(post(&app, &format!("{path}/issues"), &priya, issue).await.status, 422);
    let issue = json!({ "title": "Slow", "area_id": area["id"], "assignee_id": priyas });
    assert_eq!(post(&app, &format!("{path}/issues"), &priya, issue).await.status, 201);

    // Priya is in it, but doesn't manage it.
    let areas = json!([{ "id": area["id"], "name": "Backend" }, { "name": "Design" }]);
    let edit = json!({ "name": "Open", "areas": areas, "everyone": true, "people": [] });
    assert_eq!(change(&app, Method::PUT, &path, &priya, edit.clone()).await.status, 404);
    let edited = change(&app, Method::PUT, &path, &harsh, edit).await.body;
    assert_eq!(edited["areas"][0], json!({ "id": area["id"], "name": "Backend" }));
    assert_eq!(edited["people"].as_array().unwrap().len(), 3);
    assert_eq!(get(&app, &path, &sam).await.status, 200);

    // Leaving the workspace ends it, and gives back what was still open.
    let gone = format!("/v1/workspaces/{}/members/{}", text(&workspace), text(&priyas));
    assert_eq!(change(&app, Method::DELETE, &gone, &harsh, Value::Null).await.status, 204);
    assert_eq!(get(&app, &path, &priya).await.status, 404);
    let left = get(&app, &format!("{path}/issues/1"), &sam).await.body;
    assert!(left["assignee_name"].is_null());
}
