use std::time::Duration;

use aws_sdk_s3::{
    Client,
    config::{
        BehaviorVersion, Credentials, Region, RequestChecksumCalculation,
        ResponseChecksumValidation, timeout::TimeoutConfig,
    },
    presigning::PresigningConfig,
    types::{CorsConfiguration, CorsRule},
};
use thiserror::Error;

use crate::config::StorageConfig;

#[derive(Clone)]
pub struct Storage {
    client: Client,
    bucket: String,
}

#[derive(Debug, Error)]
#[error("storage error: {0}")]
pub struct StorageError(String);

impl StorageError {
    fn new(error: impl std::error::Error) -> Self {
        // The SDK's top-level message is vague; the cause is in the sources.
        let mut text = error.to_string();
        let mut source = error.source();
        while let Some(cause) = source {
            text.push_str(": ");
            text.push_str(&cause.to_string());
            source = cause.source();
        }
        Self(text)
    }
}

impl Storage {
    pub fn new(config: &StorageConfig) -> Self {
        let s3 = aws_sdk_s3::Config::builder()
            .behavior_version(BehaviorVersion::latest())
            .endpoint_url(&config.endpoint)
            .region(Region::new(config.region.clone()))
            .credentials_provider(Credentials::new(
                &config.access_key_id,
                &config.secret_access_key,
                None,
                None,
                "env",
            ))
            .force_path_style(true)
            // By default the SDK signs a checksum header that a browser upload
            // doesn't send, which breaks signed links.
            .request_checksum_calculation(RequestChecksumCalculation::WhenRequired)
            .response_checksum_validation(ResponseChecksumValidation::WhenRequired)
            .timeout_config(
                TimeoutConfig::builder()
                    .connect_timeout(Duration::from_secs(3))
                    .operation_timeout(Duration::from_secs(10))
                    .build(),
            )
            .build();
        Self { client: Client::from_conf(s3), bucket: config.bucket.clone() }
    }

    /// Confirms that the bucket exists and our keys can reach it.
    pub async fn check(&self) -> Result<(), StorageError> {
        self.client
            .head_bucket()
            .bucket(&self.bucket)
            .send()
            .await
            .map(|_| ())
            .map_err(StorageError::new)
    }

    /// Lets pages on these origins upload to and play from the bucket.
    pub async fn allow_origins(&self, origins: Vec<String>) -> Result<(), StorageError> {
        // One rule per origin: some servers answer a shared rule with every
        // origin in one header, which browsers reject.
        let rules = origins
            .into_iter()
            .map(|origin| {
                CorsRule::builder()
                    .allowed_origins(origin)
                    .set_allowed_methods(Some(vec!["GET".into(), "HEAD".into(), "PUT".into()]))
                    .allowed_headers("*")
                    // The browser needs this to confirm each uploaded part.
                    .expose_headers("ETag")
                    .max_age_seconds(3600)
                    .build()
            })
            .collect::<Result<Vec<_>, _>>()
            .map_err(StorageError::new)?;
        let cors = CorsConfiguration::builder()
            .set_cors_rules(Some(rules))
            .build()
            .map_err(StorageError::new)?;
        self.client
            .put_bucket_cors()
            .bucket(&self.bucket)
            .cors_configuration(cors)
            .send()
            .await
            .map(|_| ())
            .map_err(StorageError::new)
    }

    pub async fn signed_put(&self, key: &str, ttl: Duration) -> Result<String, StorageError> {
        let expires = PresigningConfig::expires_in(ttl).map_err(StorageError::new)?;
        self.client
            .put_object()
            .bucket(&self.bucket)
            .key(key)
            .presigned(expires)
            .await
            .map(|request| request.uri().to_string())
            .map_err(StorageError::new)
    }

    /// Size in bytes, or `None` when the file isn't there.
    pub async fn size(&self, key: &str) -> Result<Option<i64>, StorageError> {
        match self.client.head_object().bucket(&self.bucket).key(key).send().await {
            Ok(head) => Ok(Some(head.content_length().unwrap_or_default())),
            Err(error) if error.as_service_error().is_some_and(|e| e.is_not_found()) => Ok(None),
            Err(error) => Err(StorageError::new(error)),
        }
    }

    pub async fn delete(&self, key: &str) -> Result<(), StorageError> {
        self.client
            .delete_object()
            .bucket(&self.bucket)
            .key(key)
            .send()
            .await
            .map(|_| ())
            .map_err(StorageError::new)
    }
}
