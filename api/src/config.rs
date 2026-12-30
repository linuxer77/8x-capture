use std::env;

use thiserror::Error;

pub struct Config {
    pub port: u16,
    pub database_url: String,
    pub storage: StorageConfig,
}

pub struct StorageConfig {
    pub endpoint: String,
    pub region: String,
    pub bucket: String,
    pub access_key_id: String,
    pub secret_access_key: String,
}

#[derive(Debug, Error)]
pub enum ConfigError {
    #[error("missing environment variables: {0}")]
    Missing(String),
    #[error("PORT must be a number between 1 and 65535")]
    Port,
}

impl Config {
    pub fn from_env() -> Result<Self, ConfigError> {
        let mut missing = Vec::new();
        let mut required = |name: &'static str| match env::var(name) {
            Ok(value) if !value.trim().is_empty() => value,
            _ => {
                missing.push(name);
                String::new()
            }
        };

        let database_url = required("DATABASE_URL");
        let storage = StorageConfig {
            endpoint: required("S3_ENDPOINT"),
            bucket: required("S3_BUCKET"),
            access_key_id: required("S3_ACCESS_KEY_ID"),
            secret_access_key: required("S3_SECRET_ACCESS_KEY"),
            // R2 only accepts "auto".
            region: env::var("S3_REGION").unwrap_or_else(|_| "auto".into()),
        };
        if !missing.is_empty() {
            return Err(ConfigError::Missing(missing.join(", ")));
        }

        let port = match env::var("PORT") {
            Ok(value) => value.parse().ok().filter(|p| *p != 0).ok_or(ConfigError::Port)?,
            Err(_) => 8080,
        };

        Ok(Self { port, database_url, storage })
    }
}
