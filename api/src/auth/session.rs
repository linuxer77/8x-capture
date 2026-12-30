use axum::{
    extract::FromRequestParts,
    http::{HeaderMap, header, request::Parts},
};
use base64::{Engine, prelude::BASE64_URL_SAFE_NO_PAD};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::{AppState, error::ApiError};

const DAYS: i32 = 30;

/// Proves that the request comes from a signed-in person.
pub struct CurrentUser(pub Uuid);

impl FromRequestParts<AppState> for CurrentUser {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, ApiError> {
        let token = token(state, &parts.headers).ok_or(ApiError::SignedOut)?;
        sqlx::query_scalar(
            "SELECT user_id FROM sessions WHERE token_hash = $1 AND expires_at > now()",
        )
        .bind(hash(token))
        .fetch_optional(&state.db)
        .await?
        .map(Self)
        .ok_or(ApiError::SignedOut)
    }
}

/// The signed-in person, or nobody. For pages that work without an account.
pub struct Viewer(pub Option<Uuid>);

impl FromRequestParts<AppState> for Viewer {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, ApiError> {
        match CurrentUser::from_request_parts(parts, state).await {
            Ok(CurrentUser(user)) => Ok(Self(Some(user))),
            Err(ApiError::SignedOut) => Ok(Self(None)),
            Err(error) => Err(error),
        }
    }
}

/// Starts a session, ends the one this browser had, and returns the cookie.
pub async fn replace(
    state: &AppState,
    headers: &HeaderMap,
    user_id: Uuid,
) -> Result<String, ApiError> {
    end(state, headers).await?;
    sqlx::query("DELETE FROM sessions WHERE expires_at <= now()").execute(&state.db).await?;

    let token = random_token()?;
    sqlx::query(
        "INSERT INTO sessions (token_hash, user_id, expires_at)
         VALUES ($1, $2, now() + make_interval(days => $3))",
    )
    .bind(hash(&token))
    .bind(user_id)
    .bind(DAYS)
    .execute(&state.db)
    .await?;
    let secure = state.auth.secure();
    Ok(cookie(name(secure), &token, i64::from(DAYS) * 24 * 60 * 60, secure))
}

pub async fn end(state: &AppState, headers: &HeaderMap) -> Result<(), ApiError> {
    if let Some(token) = token(state, headers) {
        sqlx::query("DELETE FROM sessions WHERE token_hash = $1")
            .bind(hash(token))
            .execute(&state.db)
            .await?;
    }
    Ok(())
}

pub fn cleared_cookie(secure: bool) -> String {
    cookie(name(secure), "", 0, secure)
}

pub fn cookie(name: &str, value: &str, max_age: i64, secure: bool) -> String {
    let secure = if secure { "; Secure" } else { "" };
    format!("{name}={value}; Path=/; Max-Age={max_age}; HttpOnly; SameSite=Lax{secure}")
}

pub fn read_cookie<'a>(headers: &'a HeaderMap, name: &str) -> Option<&'a str> {
    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(|value| value.split(';'))
        .find_map(|pair| pair.trim().strip_prefix(name)?.strip_prefix('='))
}

pub fn random_token() -> Result<String, ApiError> {
    let mut bytes = [0; 32];
    getrandom::fill(&mut bytes).map_err(|error| ApiError::Internal(error.to_string()))?;
    Ok(BASE64_URL_SAFE_NO_PAD.encode(bytes))
}

fn token<'a>(state: &AppState, headers: &'a HeaderMap) -> Option<&'a str> {
    read_cookie(headers, name(state.auth.secure())).filter(|token| !token.is_empty())
}

/// Browsers accept the `__Host-` name only over HTTPS, and never from a
/// subdomain. Local development has no HTTPS.
fn name(secure: bool) -> &'static str {
    if secure { "__Host-session" } else { "session" }
}

pub fn hash(token: &str) -> Vec<u8> {
    Sha256::digest(token).to_vec()
}
