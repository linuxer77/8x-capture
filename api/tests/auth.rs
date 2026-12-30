mod common;

use axum::{
    Form, Json, Router,
    body::Body,
    extract::State,
    http::{HeaderMap, Request, StatusCode, header},
    routing::{get as route_get, post as route_post},
};
use capture_api::config::GithubConfig;
use common::{Reply, SITE, app_with, get, post, send, storage_config};
use serde_json::{Value, json};
use sqlx::PgPool;
use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
};
use url::Url;

const PASSWORD: &str = "correct horse battery";

fn app(db: &PgPool) -> Router {
    app_with(db.clone(), &storage_config(), None)
}

async fn sign_up(app: &Router, email: &str) -> Reply {
    let body = json!({ "name": "Priya", "email": email, "password": PASSWORD });
    post(app, "/v1/auth/signup", "", body).await
}

async fn log_in(app: &Router, email: &str, password: &str) -> Reply {
    post(app, "/v1/auth/login", "", json!({ "email": email, "password": password })).await
}

#[sqlx::test]
async fn sign_up_sign_out_and_back_in(db: PgPool) {
    let app = app(&db);
    let created = sign_up(&app, " Priya@Example.com ").await;
    assert_eq!(created.status, StatusCode::CREATED);
    assert_eq!(created.body["email"], "priya@example.com");
    let raw = created.headers[header::SET_COOKIE].to_str().unwrap();
    assert!(raw.contains("HttpOnly") && raw.contains("SameSite=Lax"));

    let cookie = created.cookie("session");
    assert_eq!(get(&app, "/v1/auth/me", &cookie).await.body["name"], "Priya");

    let out = post(&app, "/v1/auth/logout", &cookie, Value::Null).await;
    assert_eq!(out.status, StatusCode::NO_CONTENT);
    // A copy of the old cookie is useless.
    assert_eq!(get(&app, "/v1/auth/me", &cookie).await.status, StatusCode::UNAUTHORIZED);

    let back = log_in(&app, "PRIYA@example.com", PASSWORD).await;
    assert_eq!(back.status, StatusCode::OK);
    assert_ne!(back.cookie("session"), cookie);
}

#[sqlx::test]
async fn nothing_secret_is_stored_in_the_clear(db: PgPool) {
    let app = app(&db);
    let token = sign_up(&app, "priya@example.com").await.cookie("session");
    let token = token.strip_prefix("session=").unwrap();
    let hash: String =
        sqlx::query_scalar("SELECT password_hash FROM users").fetch_one(&db).await.unwrap();
    assert!(hash.starts_with("$argon2id$") && !hash.contains(PASSWORD));
    let stored: Vec<u8> =
        sqlx::query_scalar("SELECT token_hash FROM sessions").fetch_one(&db).await.unwrap();
    assert_ne!(stored, token.as_bytes());
}

#[sqlx::test]
async fn wrong_details_do_not_reveal_which_emails_exist(db: PgPool) {
    let app = app(&db);
    sign_up(&app, "priya@example.com").await;
    let wrong_password = log_in(&app, "priya@example.com", "not the password").await;
    let no_account = log_in(&app, "nobody@example.com", "not the password").await;
    assert_eq!(wrong_password.status, StatusCode::UNAUTHORIZED);
    assert_eq!(no_account.status, StatusCode::UNAUTHORIZED);
    assert_eq!(wrong_password.body, no_account.body);
}

#[sqlx::test]
async fn bad_input_names_the_field(db: PgPool) {
    let app = app(&db);
    sign_up(&app, "priya@example.com").await;
    for (name, email, password, field) in [
        (" ", "a@example.com", PASSWORD, "name"),
        ("Sam", "not an email", PASSWORD, "email"),
        ("Sam", "PRIYA@example.com", PASSWORD, "email"),
        ("Sam", "a@example.com", "short", "password"),
    ] {
        let body = json!({ "name": name, "email": email, "password": password });
        let reply = post(&app, "/v1/auth/signup", "", body).await;
        assert_eq!(reply.status, StatusCode::UNPROCESSABLE_ENTITY);
        assert_eq!(reply.body["field"], field);
    }
    let unreadable = post(&app, "/v1/auth/login", "", json!({ "email": 1 })).await;
    assert_eq!(unreadable.body["code"], "bad_request");
}

#[sqlx::test]
async fn guessing_is_stopped_even_when_sent_at_once(db: PgPool) {
    let app = app(&db);
    sign_up(&app, "priya@example.com").await;
    sign_up(&app, "sam@example.com").await;

    let mut guesses = tokio::task::JoinSet::new();
    for guess in 0..14 {
        let app = app.clone();
        guesses.spawn(async move {
            log_in(&app, "priya@example.com", &format!("wrong guess {guess}")).await.status
        });
    }
    let results = guesses.join_all().await;
    let count = |status| results.iter().filter(|found| **found == status).count();
    assert_eq!(count(StatusCode::UNAUTHORIZED), 10);
    assert_eq!(count(StatusCode::TOO_MANY_REQUESTS), 4);

    // Even the right password waits, or an attacker would learn it is right.
    let blocked = log_in(&app, "priya@example.com", PASSWORD).await;
    assert_eq!(blocked.status, StatusCode::TOO_MANY_REQUESTS);
    assert!(blocked.headers.contains_key(header::RETRY_AFTER));
    assert_eq!(blocked.body["message"], "Too many attempts. Try again in 15 minutes.");
    // Other people are not affected.
    assert_eq!(log_in(&app, "sam@example.com", PASSWORD).await.status, StatusCode::OK);

    sqlx::query("UPDATE rate_limits SET resets_at = now()").execute(&db).await.unwrap();
    assert_eq!(log_in(&app, "priya@example.com", PASSWORD).await.status, StatusCode::OK);
}

#[sqlx::test]
async fn one_address_cannot_try_many_accounts(db: PgPool) {
    let app = app(&db);
    let attempt = |address: &'static str, n: usize| {
        let body = json!({ "email": format!("{n}@example.com"), "password": "x" }).to_string();
        let request = Request::post("/v1/auth/login")
            .header(header::ORIGIN, SITE)
            .header(header::CONTENT_TYPE, "application/json")
            .header("x-test-address", address)
            .body(Body::from(body))
            .unwrap();
        let app = app.clone();
        async move { send(&app, request).await.status }
    };
    for n in 0..50 {
        assert_eq!(attempt("203.0.113.1", n).await, StatusCode::UNAUTHORIZED);
    }
    assert_eq!(attempt("203.0.113.1", 51).await, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(attempt("203.0.113.2", 52).await, StatusCode::UNAUTHORIZED);
}

#[sqlx::test]
async fn other_sites_cannot_act_for_a_visitor(db: PgPool) {
    let app = app(&db);
    let cookie = sign_up(&app, "priya@example.com").await.cookie("session");
    for origin in [None, Some("https://evil.example"), Some("null")] {
        let mut request = Request::post("/v1/auth/logout").header(header::COOKIE, &cookie);
        if let Some(origin) = origin {
            request = request.header(header::ORIGIN, origin);
        }
        let reply = send(&app, request.body(Body::empty()).unwrap()).await;
        assert_eq!(reply.status, StatusCode::FORBIDDEN);
    }
    assert_eq!(get(&app, "/v1/auth/me", &cookie).await.status, StatusCode::OK);
}

#[sqlx::test]
async fn sign_out_everywhere_ends_only_your_own_sessions(db: PgPool) {
    let app = app(&db);
    let laptop = sign_up(&app, "priya@example.com").await.cookie("session");
    let phone = log_in(&app, "priya@example.com", PASSWORD).await.cookie("session");
    let sam = sign_up(&app, "sam@example.com").await.cookie("session");

    post(&app, "/v1/auth/logout-everywhere", &laptop, Value::Null).await;
    for cookie in [&laptop, &phone] {
        assert_eq!(get(&app, "/v1/auth/me", cookie).await.status, StatusCode::UNAUTHORIZED);
    }
    assert_eq!(get(&app, "/v1/auth/me", &sam).await.status, StatusCode::OK);
}

#[sqlx::test]
async fn expired_and_invented_sessions_are_refused(db: PgPool) {
    let app = app(&db);
    let cookie = sign_up(&app, "priya@example.com").await.cookie("session");
    sqlx::query("UPDATE sessions SET expires_at = now()").execute(&db).await.unwrap();
    for cookie in [&cookie, "session=invented", "session=", ""] {
        assert_eq!(get(&app, "/v1/auth/me", cookie).await.status, StatusCode::UNAUTHORIZED);
    }
}

// GitHub. These run against a small local server that answers like GitHub.

#[derive(Clone)]
struct FakeGithub {
    /// The challenge from the sign-in link, so the verifier can be checked.
    challenge: Arc<Mutex<String>>,
    emails: Value,
}

async fn fake_github(emails: Value) -> (GithubConfig, FakeGithub) {
    async fn token(
        State(fake): State<FakeGithub>,
        Form(form): Form<HashMap<String, String>>,
    ) -> Json<Value> {
        use base64::{Engine, prelude::BASE64_URL_SAFE_NO_PAD};
        use sha2::{Digest, Sha256};
        let challenge = BASE64_URL_SAFE_NO_PAD.encode(Sha256::digest(&form["code_verifier"]));
        let good = form["code"] == "good"
            && form["client_secret"] == "secret"
            && challenge == *fake.challenge.lock().unwrap();
        Json(if good {
            json!({ "access_token": "token" })
        } else {
            json!({ "error": "bad_verification_code" })
        })
    }
    async fn user(headers: HeaderMap) -> Result<Json<Value>, StatusCode> {
        if headers[header::AUTHORIZATION] != "Bearer token" {
            return Err(StatusCode::UNAUTHORIZED);
        }
        Ok(Json(json!({ "id": 42, "login": "priya", "name": null })))
    }
    let fake = FakeGithub { challenge: Arc::default(), emails };
    let router = Router::new()
        .route("/login/oauth/access_token", route_post(token))
        .route("/user", route_get(user))
        .route(
            "/user/emails",
            route_get(|State(fake): State<FakeGithub>| async move { Json(fake.emails) }),
        )
        .with_state(fake.clone());
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, router).await.unwrap() });
    let config = GithubConfig {
        client_id: "client".into(),
        client_secret: "secret".into(),
        site_url: url.clone(),
        api_url: url,
    };
    (config, fake)
}

fn verified(email: &str) -> Value {
    json!([
        { "email": "old@example.com", "primary": false, "verified": true },
        { "email": email, "primary": true, "verified": true },
    ])
}

/// Presses the button, approves on GitHub, and comes back.
async fn github_sign_in(app: &Router, fake: &FakeGithub, next: &str) -> Reply {
    let start = get(app, &format!("/v1/auth/github?next={next}"), "").await;
    assert_eq!(start.status, StatusCode::SEE_OTHER);
    let link: HashMap<_, _> =
        Url::parse(start.location()).unwrap().query_pairs().into_owned().collect();
    assert_eq!(link["redirect_uri"], format!("{SITE}/api/v1/auth/github/callback"));
    *fake.challenge.lock().unwrap() = link["code_challenge"].clone();
    let back = format!("/v1/auth/github/callback?code=good&state={}", link["state"]);
    get(app, &back, &start.cookie("github-attempt")).await
}

#[sqlx::test]
async fn github_signs_in_and_returns_to_the_same_page(db: PgPool) {
    let (config, fake) = fake_github(verified("Priya@example.com")).await;
    let app = app_with(db.clone(), &storage_config(), Some(config));

    let first = github_sign_in(&app, &fake, "/v/abc").await;
    assert_eq!(first.location(), format!("{SITE}/v/abc"));
    let me = get(&app, "/v1/auth/me", &first.cookie("session")).await;
    assert_eq!(me.body["email"], "priya@example.com");
    assert_eq!(me.body["name"], "priya");
    assert_eq!(me.body["has_github"], true);
    assert_eq!(me.body["has_password"], false);

    let second = github_sign_in(&app, &fake, "https://evil.example").await;
    assert_eq!(second.location(), format!("{SITE}/account"));
    let again = get(&app, "/v1/auth/me", &second.cookie("session")).await;
    assert_eq!(again.body["id"], me.body["id"]);
}

#[sqlx::test]
async fn github_does_not_take_over_a_password_account(db: PgPool) {
    let (config, fake) = fake_github(verified("priya@example.com")).await;
    let app = app_with(db, &storage_config(), Some(config));
    sign_up(&app, "priya@example.com").await;
    let reply = github_sign_in(&app, &fake, "/v/abc").await;
    assert_eq!(
        reply.location(),
        format!("{SITE}/sign-in?error=github_email_taken&next=%2Fv%2Fabc")
    );
}

#[sqlx::test]
async fn github_needs_a_verified_email(db: PgPool) {
    let emails = json!([{ "email": "priya@example.com", "primary": true, "verified": false }]);
    let (config, fake) = fake_github(emails).await;
    let app = app_with(db, &storage_config(), Some(config));
    let reply = github_sign_in(&app, &fake, "/").await;
    assert!(reply.location().contains("error=github_no_email"));
}

#[sqlx::test]
async fn github_problems_return_to_the_sign_in_page(db: PgPool) {
    let (config, _fake) = fake_github(verified("priya@example.com")).await;
    let app = app_with(db.clone(), &storage_config(), Some(config));
    let start = get(&app, "/v1/auth/github?next=/v/abc", "").await;
    let attempt = start.cookie("github-attempt");
    let link = Url::parse(start.location()).unwrap();
    let state = link.query_pairs().find(|(key, _)| key == "state").unwrap().1.into_owned();

    for (query, cookie, error) in [
        (format!("error=access_denied&state={state}"), attempt.as_str(), "github_cancelled"),
        (format!("code=good&state={state}"), "", "github_expired"),
        ("code=good&state=forged".into(), &attempt, "github_expired"),
        ("code=good".into(), &attempt, "github_expired"),
        (format!("code=bad&state={state}"), &attempt, "github_unavailable"),
    ] {
        let reply = get(&app, &format!("/v1/auth/github/callback?{query}"), cookie).await;
        assert!(reply.location().contains(&format!("error={error}")), "{query}");
    }
    let sessions: i64 =
        sqlx::query_scalar("SELECT count(*) FROM sessions").fetch_one(&db).await.unwrap();
    assert_eq!(sessions, 0);
}

#[sqlx::test]
async fn github_is_absent_when_not_set_up(db: PgPool) {
    let app = app(&db);
    assert_eq!(get(&app, "/v1/auth/options", "").await.body["github"], false);
    assert_eq!(get(&app, "/v1/auth/github", "").await.status, StatusCode::NOT_FOUND);
}
