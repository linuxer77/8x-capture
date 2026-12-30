pub mod github;
mod password;
mod rate_limit;
mod session;

use axum::{
    Json,
    extract::{Request, State},
    http::{HeaderMap, Method, StatusCode, header},
    middleware::Next,
    response::{AppendHeaders, IntoResponse, Response},
};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use tokio::sync::Semaphore;
use utoipa::ToSchema;
use utoipa_axum::{router::OpenApiRouter, routes};
use uuid::Uuid;

use crate::{
    AppState,
    config::AuthConfig,
    error::{ApiError, ApiJson, ErrorBody},
};
pub use rate_limit::Limit;
pub use session::{CurrentUser, Viewer, hash as hash_token, random_token, read_cookie};

const LOGIN_BY_ACCOUNT: Limit = Limit { name: "login-account", max: 10, minutes: 15 };
const LOGIN_BY_ADDRESS: Limit = Limit { name: "login-address", max: 50, minutes: 15 };
const SIGNUP_BY_ADDRESS: Limit = Limit { name: "signup-address", max: 20, minutes: 60 };

pub struct Auth {
    config: AuthConfig,
    http: reqwest::Client,
    /// Hashing a password takes about 19 MB, so only a few run at once.
    hashing: Semaphore,
}

impl Auth {
    pub fn new(config: AuthConfig) -> Result<Self, reqwest::Error> {
        let http = reqwest::Client::builder()
            .user_agent("8x-capture")
            .timeout(std::time::Duration::from_secs(10))
            .redirect(reqwest::redirect::Policy::none())
            .build()?;
        Ok(Self { config, http, hashing: Semaphore::new(2) })
    }

    fn secure(&self) -> bool {
        self.config.public_url.starts_with("https://")
    }

    pub fn public_url(&self) -> &str {
        &self.config.public_url
    }

    pub fn cookie(&self, name: &str, value: &str, max_age: i64) -> String {
        session::cookie(name, value, max_age, self.secure())
    }

    pub async fn hash_password(&self, password: String) -> Result<String, ApiError> {
        password::hash(&self.hashing, password).await
    }

    pub async fn password_matches(&self, given: String, hash: String) -> Result<bool, ApiError> {
        password::verify(&self.hashing, given, Some(hash)).await
    }

    pub fn client_address<'a>(&self, headers: &'a HeaderMap) -> Option<&'a str> {
        let value = headers.get(self.config.client_ip_header.as_deref()?)?.to_str().ok()?;
        value.split(',').next().map(str::trim).filter(|address| !address.is_empty())
    }
}

pub fn router() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(signup))
        .routes(routes!(login))
        .routes(routes!(logout))
        .routes(routes!(logout_everywhere))
        .routes(routes!(me))
        .routes(routes!(options))
        .routes(routes!(github::start))
        .routes(routes!(github::callback))
}

/// Browsers always send `Origin` with a request that changes something, so
/// another site can't act for a signed-in visitor.
pub async fn require_same_origin(
    State(state): State<AppState>,
    request: Request,
    next: Next,
) -> Response {
    let reads = matches!(*request.method(), Method::GET | Method::HEAD | Method::OPTIONS);
    let origin = request.headers().get(header::ORIGIN).map(|value| value.as_bytes());
    if reads || origin == Some(state.auth.config.public_url.as_bytes()) {
        next.run(request).await
    } else {
        ApiError::WrongOrigin.into_response()
    }
}

#[derive(Serialize, ToSchema)]
pub struct User {
    pub id: Uuid,
    pub name: String,
    pub email: String,
    /// Can sign in with a password.
    pub has_password: bool,
    /// Can sign in with GitHub.
    pub has_github: bool,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
}

async fn load_user(db: &PgPool, id: Uuid) -> Result<User, ApiError> {
    let (name, email, has_password, has_github, created_at) = sqlx::query_as(
        "SELECT name, email, password_hash IS NOT NULL,
                EXISTS (SELECT 1 FROM oauth_accounts WHERE user_id = users.id AND provider = 'github'),
                created_at
         FROM users WHERE id = $1",
    )
    .bind(id)
    .fetch_optional(db)
    .await?
    .ok_or(ApiError::SignedOut)?;
    Ok(User { id, name, email, has_password, has_github, created_at })
}

#[derive(Deserialize, ToSchema)]
pub struct SignupInput {
    pub name: String,
    pub email: String,
    pub password: String,
}

/// Create an account and sign in.
#[utoipa::path(
    post,
    path = "/v1/auth/signup",
    request_body = SignupInput,
    responses(
        (status = 201, body = User),
        (status = 422, body = ErrorBody),
        (status = 429, body = ErrorBody),
    )
)]
pub async fn signup(
    State(state): State<AppState>,
    headers: HeaderMap,
    ApiJson(input): ApiJson<SignupInput>,
) -> Result<Response, ApiError> {
    let name = valid_name(&input.name)?;
    let email = valid_email(&input.email)?;
    password::validate(&input.password)?;
    if let Some(address) = state.auth.client_address(&headers) {
        SIGNUP_BY_ADDRESS.hit(&state.db, address).await?;
    }

    let hash = password::hash(&state.auth.hashing, input.password).await?;
    let id = Uuid::now_v7();
    sqlx::query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, $3, $4)")
        .bind(id)
        .bind(&email)
        .bind(&name)
        .bind(hash)
        .execute(&state.db)
        .await
        .map_err(|error| match error.as_database_error() {
            Some(database) if database.is_unique_violation() => ApiError::Invalid {
                field: "email",
                code: "email_taken",
                message: "This email already has an account. Sign in instead.",
            },
            _ => error.into(),
        })?;
    signed_in(&state, &headers, id, StatusCode::CREATED).await
}

#[derive(Deserialize, ToSchema)]
pub struct LoginInput {
    pub email: String,
    pub password: String,
}

/// Sign in with an email and password.
#[utoipa::path(
    post,
    path = "/v1/auth/login",
    request_body = LoginInput,
    responses(
        (status = 200, body = User),
        (status = 401, body = ErrorBody),
        (status = 429, body = ErrorBody),
    )
)]
pub async fn login(
    State(state): State<AppState>,
    headers: HeaderMap,
    ApiJson(input): ApiJson<LoginInput>,
) -> Result<Response, ApiError> {
    let email = input.email.trim().to_lowercase();
    // Counted before checking, so guesses sent at the same time all count.
    if let Some(address) = state.auth.client_address(&headers) {
        LOGIN_BY_ADDRESS.hit(&state.db, address).await?;
    }
    LOGIN_BY_ACCOUNT.hit(&state.db, &email).await?;

    let user: Option<(Uuid, Option<String>)> =
        sqlx::query_as("SELECT id, password_hash FROM users WHERE email = $1")
            .bind(&email)
            .fetch_optional(&state.db)
            .await?;
    let (id, hash) = user.map_or((None, None), |(id, hash)| (Some(id), hash));
    // Runs even when there is no such account, so the time taken doesn't
    // reveal which emails exist.
    let correct = password::verify(&state.auth.hashing, input.password, hash).await?;
    let Some(id) = id.filter(|_| correct) else {
        return Err(ApiError::WrongCredentials);
    };

    LOGIN_BY_ACCOUNT.clear(&state.db, &email).await?;
    signed_in(&state, &headers, id, StatusCode::OK).await
}

async fn signed_in(
    state: &AppState,
    headers: &HeaderMap,
    id: Uuid,
    status: StatusCode,
) -> Result<Response, ApiError> {
    let user = load_user(&state.db, id).await?;
    let cookie = session::replace(state, headers, id).await?;
    Ok((status, AppendHeaders([(header::SET_COOKIE, cookie)]), Json(user)).into_response())
}

/// Sign out here. The session stops working on the server too.
#[utoipa::path(post, path = "/v1/auth/logout", responses((status = 204)))]
pub async fn logout(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Response, ApiError> {
    session::end(&state, &headers).await?;
    Ok(signed_out(&state))
}

/// Sign out on every device.
#[utoipa::path(
    post,
    path = "/v1/auth/logout-everywhere",
    responses((status = 204), (status = 401, body = ErrorBody))
)]
pub async fn logout_everywhere(
    State(state): State<AppState>,
    CurrentUser(user_id): CurrentUser,
) -> Result<Response, ApiError> {
    sqlx::query("DELETE FROM sessions WHERE user_id = $1").bind(user_id).execute(&state.db).await?;
    Ok(signed_out(&state))
}

fn signed_out(state: &AppState) -> Response {
    let cookie = session::cleared_cookie(state.auth.secure());
    (StatusCode::NO_CONTENT, AppendHeaders([(header::SET_COOKIE, cookie)])).into_response()
}

/// The signed-in person.
#[utoipa::path(
    get,
    path = "/v1/auth/me",
    responses((status = 200, body = User), (status = 401, body = ErrorBody))
)]
pub async fn me(
    State(state): State<AppState>,
    CurrentUser(user_id): CurrentUser,
) -> Result<Response, ApiError> {
    let user = load_user(&state.db, user_id).await?;
    Ok(([(header::CACHE_CONTROL, "no-store")], Json(user)).into_response())
}

#[derive(Serialize, ToSchema)]
pub struct AuthOptions {
    /// GitHub sign-in is set up on this server.
    pub github: bool,
}

/// Which ways of signing in are available.
#[utoipa::path(get, path = "/v1/auth/options", responses((status = 200, body = AuthOptions)))]
pub async fn options(State(state): State<AppState>) -> Json<AuthOptions> {
    Json(AuthOptions { github: state.auth.config.github.is_some() })
}

fn valid_name(name: &str) -> Result<String, ApiError> {
    let name = name.split_whitespace().collect::<Vec<_>>().join(" ");
    if name.is_empty() {
        return Err(ApiError::Invalid {
            field: "name",
            code: "name_missing",
            message: "Enter your name.",
        });
    }
    if name.chars().count() > 80 || name.chars().any(char::is_control) {
        return Err(ApiError::Invalid {
            field: "name",
            code: "name_invalid",
            message: "Use a name of up to 80 characters.",
        });
    }
    Ok(name)
}

fn valid_email(email: &str) -> Result<String, ApiError> {
    let email = email.trim().to_lowercase();
    let parts = email.split_once('@').filter(|(user, host)| {
        !user.is_empty()
            && host.split('.').count() > 1
            && host.split('.').all(|label| !label.is_empty())
            && !host.contains('@')
    });
    let odd = email.chars().any(|c| c.is_whitespace() || c.is_control());
    if parts.is_none() || odd || email.len() > 254 {
        return Err(ApiError::Invalid {
            field: "email",
            code: "email_invalid",
            message: "Enter an email like name@example.com.",
        });
    }
    Ok(email)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn emails() {
        assert_eq!(valid_email("  Priya@Example.com ").unwrap(), "priya@example.com");
        for bad in
            ["", "priya", "@example.com", "priya@", "priya@com", "a@b..c", "a b@c.de", "a@b@c.de"]
        {
            assert!(valid_email(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn names() {
        assert_eq!(valid_name("  Priya   Shah ").unwrap(), "Priya Shah");
        assert!(valid_name("   ").is_err());
        assert!(valid_name(&"a".repeat(81)).is_err());
        assert!(valid_name(&"é".repeat(80)).is_ok());
    }
}
