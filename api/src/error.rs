use std::borrow::Cow;

use axum::{
    Json,
    extract::{FromRequest, Request, rejection::JsonRejection},
    http::{StatusCode, header::RETRY_AFTER},
    response::{IntoResponse, Response},
};
use serde::{Serialize, de::DeserializeOwned};
use thiserror::Error;
use utoipa::ToSchema;

#[derive(Debug, Error)]
pub enum ApiError {
    #[error("not found")]
    NotFound,
    #[error("not signed in")]
    SignedOut,
    #[error("this video has a password")]
    PasswordNeeded,
    #[error("wrong email or password")]
    WrongCredentials,
    #[error("invalid {field}")]
    Invalid { field: &'static str, code: &'static str, message: &'static str },
    #[error("too many attempts")]
    TooManyAttempts { seconds: i64 },
    #[error("request came from another site")]
    WrongOrigin,
    #[error("unreadable request")]
    BadRequest(#[from] JsonRejection),
    #[error("database error")]
    Database(#[from] sqlx::Error),
    #[error(transparent)]
    Storage(#[from] crate::storage::StorageError),
    #[error("internal error: {0}")]
    Internal(String),
}

#[derive(Serialize, ToSchema)]
pub struct ErrorBody {
    /// Stable identifier the website can switch on.
    pub code: &'static str,
    /// Plain sentence that can be shown to a person.
    pub message: Cow<'static, str>,
    /// The form field this is about, if it is about one.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub field: Option<&'static str>,
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let mut field = None;
        let mut retry_after = None;
        let (status, code, message): (_, _, Cow<'static, str>) = match self {
            Self::NotFound => (StatusCode::NOT_FOUND, "not_found", "This doesn't exist.".into()),
            Self::SignedOut => {
                (StatusCode::UNAUTHORIZED, "signed_out", "Sign in to continue.".into())
            }
            Self::PasswordNeeded => {
                (StatusCode::UNAUTHORIZED, "password_needed", "This video has a password.".into())
            }
            Self::WrongCredentials => (
                StatusCode::UNAUTHORIZED,
                "wrong_credentials",
                "That email and password don't match.".into(),
            ),
            Self::Invalid { field: name, code, message } => {
                field = Some(name);
                (StatusCode::UNPROCESSABLE_ENTITY, code, message.into())
            }
            Self::TooManyAttempts { seconds } => {
                retry_after = Some(seconds);
                let wait = match (seconds + 59) / 60 {
                    ..=1 => "a minute".to_owned(),
                    minutes => format!("{minutes} minutes"),
                };
                (
                    StatusCode::TOO_MANY_REQUESTS,
                    "too_many_attempts",
                    format!("Too many attempts. Try again in {wait}.").into(),
                )
            }
            Self::WrongOrigin => (
                StatusCode::FORBIDDEN,
                "wrong_origin",
                "This request came from another site, so it was blocked.".into(),
            ),
            Self::BadRequest(rejection) => {
                (rejection.status(), "bad_request", "The request couldn't be read.".into())
            }
            Self::Database(error) => {
                tracing::error!(%error, "database error");
                internal()
            }
            Self::Storage(error) => {
                tracing::error!(%error, "storage error");
                internal()
            }
            Self::Internal(error) => {
                tracing::error!(%error, "internal error");
                internal()
            }
        };
        let mut response = (status, Json(ErrorBody { code, message, field })).into_response();
        if let Some(seconds) = retry_after {
            response.headers_mut().insert(RETRY_AFTER, seconds.into());
        }
        response
    }
}

fn internal() -> (StatusCode, &'static str, Cow<'static, str>) {
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        "internal",
        "The server couldn't finish this. Try again in a moment.".into(),
    )
}

/// `axum::Json`, with unreadable input reported as our own error body.
pub struct ApiJson<T>(pub T);

impl<S: Send + Sync, T: DeserializeOwned> FromRequest<S> for ApiJson<T> {
    type Rejection = ApiError;

    async fn from_request(request: Request, state: &S) -> Result<Self, ApiError> {
        let Json(value) = Json::from_request(request, state).await?;
        Ok(Self(value))
    }
}
