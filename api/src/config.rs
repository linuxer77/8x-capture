use std::env;

use thiserror::Error;

pub struct Config {
    pub port: u16,
    pub database_url: String,
    pub storage: StorageConfig,
    pub auth: AuthConfig,
    pub ai: AiConfig,
}

/// Outside services. Each feature is offered only when its key is set.
#[derive(Default)]
pub struct AiConfig {
    /// Speech to text.
    pub deepgram: Option<ServiceConfig>,
    /// Handoffs, written by DeepSeek.
    pub opendesign: Option<ServiceConfig>,
}

pub struct ServiceConfig {
    pub key: String,
    pub url: String,
}

pub struct AuthConfig {
    /// Where people open the site, such as `https://capture.example`.
    pub public_url: String,
    /// Header in which the proxy in front of us puts the visitor's address.
    pub client_ip_header: Option<String>,
    pub github: Option<GithubConfig>,
}

pub struct GithubConfig {
    pub client_id: String,
    pub client_secret: String,
    pub site_url: String,
    pub api_url: String,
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
    #[error("PUBLIC_URL must look like https://example.com, with nothing after the host")]
    PublicUrl,
    #[error("set both GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET, or neither")]
    Github,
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
        let public_url = required("PUBLIC_URL");
        if !missing.is_empty() {
            return Err(ConfigError::Missing(missing.join(", ")));
        }

        let port = match env::var("PORT") {
            Ok(value) => value.parse().ok().filter(|p| *p != 0).ok_or(ConfigError::Port)?,
            Err(_) => 8080,
        };

        // Compared with the browser's Origin header, so it has to match exactly.
        let parsed = url::Url::parse(&public_url).map_err(|_| ConfigError::PublicUrl)?;
        if parsed.origin().ascii_serialization() != public_url {
            return Err(ConfigError::PublicUrl);
        }

        let github = match (optional("GITHUB_CLIENT_ID"), optional("GITHUB_CLIENT_SECRET")) {
            (Some(client_id), Some(client_secret)) => Some(GithubConfig {
                client_id,
                client_secret,
                site_url: "https://github.com".into(),
                api_url: "https://api.github.com".into(),
            }),
            (None, None) => None,
            _ => return Err(ConfigError::Github),
        };
        let auth =
            AuthConfig { public_url, client_ip_header: optional("CLIENT_IP_HEADER"), github };

        let service = |key, url, usual: &str| {
            optional(key).map(|key| ServiceConfig {
                key,
                url: optional(url).unwrap_or_else(|| usual.into()),
            })
        };
        let ai = AiConfig {
            deepgram: service("DEEPGRAM_KEY", "DEEPGRAM_BASE_URL", "https://api.deepgram.com/v1"),
            opendesign: service(
                "OPENDESIGN_API_KEY",
                "OPENDESIGN_BASE_URL",
                "https://amr-link.open-design.ai/v1",
            ),
        };

        Ok(Self { port, database_url, storage, auth, ai })
    }
}

fn optional(name: &str) -> Option<String> {
    env::var(name).ok().filter(|value| !value.trim().is_empty())
}
