use std::sync::LazyLock;

use argon2::{
    Argon2,
    password_hash::{PasswordHasher, PasswordVerifier, phc::PasswordHash},
};
use tokio::{sync::Semaphore, task::spawn_blocking};

use crate::error::ApiError;

/// Compared against when an account has no password, to take the same time.
static NO_PASSWORD: LazyLock<Option<String>> = LazyLock::new(|| compute("no such account").ok());

pub fn validate(password: &str) -> Result<(), ApiError> {
    let message = match password.chars().count() {
        ..10 => "Use at least 10 characters.",
        129.. => "Use 128 characters or fewer.",
        _ => return Ok(()),
    };
    Err(ApiError::Invalid { field: "password", code: "password_length", message })
}

pub async fn hash(slots: &Semaphore, password: String) -> Result<String, ApiError> {
    blocking(slots, move || compute(&password)).await?
}

pub async fn verify(
    slots: &Semaphore,
    password: String,
    hash: Option<String>,
) -> Result<bool, ApiError> {
    blocking(slots, move || {
        let real = hash.is_some();
        let Some(hash) = hash.or_else(|| NO_PASSWORD.clone()) else { return false };
        let matches = PasswordHash::new(&hash).is_ok_and(|hash| {
            Argon2::default().verify_password(password.as_bytes(), &hash).is_ok()
        });
        matches && real
    })
    .await
}

fn compute(password: &str) -> Result<String, ApiError> {
    Argon2::default()
        .hash_password(password.as_bytes())
        .map(|hash| hash.to_string())
        .map_err(|error| ApiError::Internal(error.to_string()))
}

async fn blocking<T: Send + 'static>(
    slots: &Semaphore,
    work: impl FnOnce() -> T + Send + 'static,
) -> Result<T, ApiError> {
    let _slot = slots.acquire().await.map_err(|error| ApiError::Internal(error.to_string()))?;
    spawn_blocking(work).await.map_err(|error| ApiError::Internal(error.to_string()))
}
