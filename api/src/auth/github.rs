use axum::{
    extract::{Query, State},
    http::{HeaderMap, StatusCode, header},
    response::{AppendHeaders, IntoResponse, Response},
};
use base64::{Engine, prelude::BASE64_URL_SAFE_NO_PAD};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;
use url::Url;
use utoipa::IntoParams;
use uuid::Uuid;

use super::session::{self, cookie, random_token, read_cookie};
use crate::{AppState, config::GithubConfig, error::ApiError};

const ATTEMPT_COOKIE: &str = "github-attempt";
const ATTEMPT_SECONDS: i64 = 10 * 60;
const AFTER_SIGN_IN: &str = "/account";

/// Kept in the visitor's browser between leaving for GitHub and coming back.
#[derive(Serialize, Deserialize)]
struct Attempt {
    state: String,
    verifier: String,
    next: String,
}

enum Failure {
    Cancelled,
    /// The attempt is too old, or was started in another browser.
    Expired,
    NoVerifiedEmail,
    /// The email belongs to an account that doesn't use this GitHub account.
    /// Joining them silently would hand over an account to whoever typed the
    /// email first.
    EmailTaken,
    Unavailable(String),
}

impl Failure {
    fn code(&self) -> &'static str {
        match self {
            Self::Cancelled => "github_cancelled",
            Self::Expired => "github_expired",
            Self::NoVerifiedEmail => "github_no_email",
            Self::EmailTaken => "github_email_taken",
            Self::Unavailable(_) => "github_unavailable",
        }
    }
}

impl From<reqwest::Error> for Failure {
    fn from(error: reqwest::Error) -> Self {
        Self::Unavailable(error.without_url().to_string())
    }
}

impl From<sqlx::Error> for Failure {
    fn from(error: sqlx::Error) -> Self {
        Self::Unavailable(error.to_string())
    }
}

#[derive(Deserialize, IntoParams)]
pub struct StartQuery {
    /// Page on this site to return to.
    next: Option<String>,
}

/// Send the visitor to GitHub to sign in.
#[utoipa::path(get, path = "/v1/auth/github", params(StartQuery), responses((status = 303), (status = 404)))]
pub async fn start(
    State(state): State<AppState>,
    Query(query): Query<StartQuery>,
) -> Result<Response, ApiError> {
    let github = state.auth.config.github.as_ref().ok_or(ApiError::NotFound)?;
    let attempt = Attempt {
        state: random_token()?,
        verifier: random_token()?,
        next: safe_next(query.next.as_deref()).to_owned(),
    };
    let challenge = BASE64_URL_SAFE_NO_PAD.encode(Sha256::digest(&attempt.verifier));
    let target = Url::parse_with_params(
        &format!("{}/login/oauth/authorize", github.site_url),
        [
            ("client_id", github.client_id.as_str()),
            ("redirect_uri", &callback_url(&state)),
            ("scope", "read:user user:email"),
            ("state", &attempt.state),
            ("code_challenge", &challenge),
            ("code_challenge_method", "S256"),
        ],
    )
    .map_err(|error| ApiError::Internal(error.to_string()))?;

    let json =
        serde_json::to_vec(&attempt).map_err(|error| ApiError::Internal(error.to_string()))?;
    let value = BASE64_URL_SAFE_NO_PAD.encode(json);
    let attempt = cookie(ATTEMPT_COOKIE, &value, ATTEMPT_SECONDS, state.auth.secure());
    Ok(redirect(target.as_str(), [attempt]))
}

#[derive(Deserialize, IntoParams)]
pub struct CallbackQuery {
    code: Option<String>,
    state: Option<String>,
}

/// Where GitHub sends the visitor back to.
#[utoipa::path(get, path = "/v1/auth/github/callback", params(CallbackQuery), responses((status = 303), (status = 404)))]
pub async fn callback(
    State(state): State<AppState>,
    Query(query): Query<CallbackQuery>,
    headers: HeaderMap,
) -> Result<Response, ApiError> {
    let github = state.auth.config.github.as_ref().ok_or(ApiError::NotFound)?;
    let attempt: Option<Attempt> = read_cookie(&headers, ATTEMPT_COOKIE)
        .and_then(|value| BASE64_URL_SAFE_NO_PAD.decode(value).ok())
        .and_then(|json| serde_json::from_slice(&json).ok());
    let next = safe_next(attempt.as_ref().map(|attempt| attempt.next.as_str())).to_owned();
    let used = cookie(ATTEMPT_COOKIE, "", 0, state.auth.secure());

    match finish(&state, github, attempt, query).await {
        Ok(user_id) => {
            let session = session::replace(&state, &headers, user_id).await?;
            let target = format!("{}{next}", state.auth.config.public_url);
            Ok(redirect(&target, [used, session]))
        }
        Err(failure) => {
            if let Failure::Unavailable(error) = &failure {
                tracing::error!(%error, "GitHub sign-in failed");
            }
            let target = Url::parse_with_params(
                &format!("{}/sign-in", state.auth.config.public_url),
                [("error", failure.code()), ("next", &next)],
            )
            .map_err(|error| ApiError::Internal(error.to_string()))?;
            Ok(redirect(target.as_str(), [used]))
        }
    }
}

async fn finish(
    state: &AppState,
    github: &GithubConfig,
    attempt: Option<Attempt>,
    query: CallbackQuery,
) -> Result<Uuid, Failure> {
    let attempt = attempt.ok_or(Failure::Expired)?;
    let returned = query.state.unwrap_or_default();
    if !bool::from(returned.as_bytes().ct_eq(attempt.state.as_bytes())) {
        return Err(Failure::Expired);
    }
    let code = query.code.ok_or(Failure::Cancelled)?;
    let profile = fetch_profile(state, github, &code, &attempt.verifier).await?;
    find_or_create(state, profile).await
}

struct Profile {
    id: String,
    name: String,
    email: String,
}

async fn fetch_profile(
    state: &AppState,
    github: &GithubConfig,
    code: &str,
    verifier: &str,
) -> Result<Profile, Failure> {
    #[derive(Deserialize)]
    struct Token {
        access_token: Option<String>,
        error: Option<String>,
    }
    #[derive(Deserialize)]
    struct Account {
        id: i64,
        login: String,
        name: Option<String>,
    }
    #[derive(Deserialize)]
    struct Email {
        email: String,
        primary: bool,
        verified: bool,
    }

    let http = &state.auth.http;
    // GitHub reports problems here with status 200 and an `error` field.
    let token: Token = http
        .post(format!("{}/login/oauth/access_token", github.site_url))
        .header(header::ACCEPT, "application/json")
        .form(&[
            ("client_id", github.client_id.as_str()),
            ("client_secret", &github.client_secret),
            ("code", code),
            ("redirect_uri", &callback_url(state)),
            ("code_verifier", verifier),
        ])
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;
    let token = token.access_token.ok_or_else(|| {
        Failure::Unavailable(token.error.unwrap_or_else(|| "no access token".into()))
    })?;

    let get = |path: &str| {
        http.get(format!("{}{path}", github.api_url))
            .bearer_auth(&token)
            .header(header::ACCEPT, "application/vnd.github+json")
            .send()
    };
    let (account, emails) = tokio::try_join!(get("/user"), get("/user/emails"))?;
    let account: Account = account.error_for_status()?.json().await?;
    let emails: Vec<Email> = emails.error_for_status()?.json().await?;
    let email = emails
        .into_iter()
        .find(|email| email.primary && email.verified)
        .ok_or(Failure::NoVerifiedEmail)?;

    let name = account.name.filter(|name| !name.trim().is_empty()).unwrap_or(account.login);
    Ok(Profile {
        id: account.id.to_string(),
        name: name.trim().chars().take(80).collect(),
        email: email.email.to_lowercase(),
    })
}

async fn find_or_create(state: &AppState, profile: Profile) -> Result<Uuid, Failure> {
    let mut transaction = state.db.begin().await?;
    let existing = sqlx::query_scalar(
        "SELECT user_id FROM oauth_accounts WHERE provider = 'github' AND provider_user_id = $1",
    )
    .bind(&profile.id)
    .fetch_optional(&mut *transaction)
    .await?;
    if let Some(user_id) = existing {
        return Ok(user_id);
    }

    let user_id = Uuid::now_v7();
    let created = sqlx::query(
        "INSERT INTO users (id, email, name) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING",
    )
    .bind(user_id)
    .bind(&profile.email)
    .bind(&profile.name)
    .execute(&mut *transaction)
    .await?;
    if created.rows_affected() == 0 {
        return Err(Failure::EmailTaken);
    }
    sqlx::query(
        "INSERT INTO oauth_accounts (provider, provider_user_id, user_id) VALUES ('github', $1, $2)",
    )
    .bind(&profile.id)
    .bind(user_id)
    .execute(&mut *transaction)
    .await?;
    transaction.commit().await?;
    Ok(user_id)
}

fn callback_url(state: &AppState) -> String {
    format!("{}/api/v1/auth/github/callback", state.auth.config.public_url)
}

fn redirect<const N: usize>(target: &str, cookies: [String; N]) -> Response {
    let cookies = AppendHeaders(cookies.map(|cookie| (header::SET_COOKIE, cookie)));
    (StatusCode::SEE_OTHER, [(header::LOCATION, target)], cookies).into_response()
}

/// Only a path on this site, so a link can't send people somewhere else after
/// they sign in.
fn safe_next(next: Option<&str>) -> &str {
    next.filter(|path| {
        path.starts_with('/')
            && !path.starts_with("//")
            && path.len() <= 512
            && path.bytes().all(|byte| byte.is_ascii_graphic() && byte != b'\\')
    })
    .unwrap_or(AFTER_SIGN_IN)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_returns_to_this_site() {
        assert_eq!(safe_next(Some("/v/abc?t=14")), "/v/abc?t=14");
        for bad in ["", "https://evil.example", "//evil.example", "/\\evil.example", "/a\r\nb", "x"]
        {
            assert_eq!(safe_next(Some(bad)), AFTER_SIGN_IN, "{bad}");
        }
        assert_eq!(safe_next(None), AFTER_SIGN_IN);
    }
}
