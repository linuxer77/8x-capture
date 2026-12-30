use std::{collections::BTreeMap, time::Duration};

use aws_sdk_s3::{
    Client,
    config::{
        BehaviorVersion, Credentials, Region, RequestChecksumCalculation,
        ResponseChecksumValidation, timeout::TimeoutConfig,
    },
    error::ProvideErrorMetadata,
    presigning::PresigningConfig,
    types::{CompletedMultipartUpload, CompletedPart, CorsConfiguration, CorsRule},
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

/// One piece of an unfinished upload.
pub struct Part {
    pub number: i32,
    pub size: i64,
    pub tag: String,
}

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

    /// With a length, the link accepts a file of exactly that size.
    pub async fn signed_put(
        &self,
        key: &str,
        length: Option<i64>,
        ttl: Duration,
    ) -> Result<String, StorageError> {
        let expires = PresigningConfig::expires_in(ttl).map_err(StorageError::new)?;
        self.client
            .put_object()
            .bucket(&self.bucket)
            .key(key)
            .set_content_length(length)
            .presigned(expires)
            .await
            .map(|request| request.uri().to_string())
            .map_err(StorageError::new)
    }

    pub async fn signed_get(
        &self,
        key: &str,
        ttl: Duration,
        disposition: Option<&str>,
    ) -> Result<String, StorageError> {
        let expires = PresigningConfig::expires_in(ttl).map_err(StorageError::new)?;
        self.client
            .get_object()
            .bucket(&self.bucket)
            .key(key)
            .set_response_content_disposition(disposition.map(Into::into))
            .presigned(expires)
            .await
            .map(|request| request.uri().to_string())
            .map_err(StorageError::new)
    }

    pub async fn start_upload(&self, key: &str, kind: &str) -> Result<String, StorageError> {
        let started = self
            .client
            .create_multipart_upload()
            .bucket(&self.bucket)
            .key(key)
            .content_type(kind)
            .send()
            .await
            .map_err(StorageError::new)?;
        started.upload_id.ok_or_else(|| StorageError("the upload has no id".into()))
    }

    /// A link that accepts one part of exactly this length.
    pub async fn signed_part(
        &self,
        key: &str,
        upload_id: &str,
        number: i32,
        length: i64,
        ttl: Duration,
    ) -> Result<String, StorageError> {
        let expires = PresigningConfig::expires_in(ttl).map_err(StorageError::new)?;
        self.client
            .upload_part()
            .bucket(&self.bucket)
            .key(key)
            .upload_id(upload_id)
            .part_number(number)
            .content_length(length)
            .presigned(expires)
            .await
            .map(|request| request.uri().to_string())
            .map_err(StorageError::new)
    }

    /// Parts that have arrived, or `None` when there's no such unfinished upload.
    pub async fn parts(
        &self,
        key: &str,
        upload_id: &str,
    ) -> Result<Option<Vec<Part>>, StorageError> {
        let mut pages = self
            .client
            .list_parts()
            .bucket(&self.bucket)
            .key(key)
            .upload_id(upload_id)
            .into_paginator()
            .items()
            .send();
        let mut parts = Vec::new();
        while let Some(part) = pages.next().await {
            match part {
                Ok(part) => parts.push(Part {
                    number: part.part_number.unwrap_or_default(),
                    size: part.size.unwrap_or_default(),
                    tag: part.e_tag.unwrap_or_default(),
                }),
                Err(error) if is_missing_upload(&error) => return Ok(None),
                Err(error) => return Err(StorageError::new(error)),
            }
        }
        Ok(Some(parts))
    }

    pub async fn finish_upload(
        &self,
        key: &str,
        upload_id: &str,
        parts: BTreeMap<i32, String>,
    ) -> Result<(), StorageError> {
        let parts = parts
            .into_iter()
            .map(|(number, tag)| CompletedPart::builder().part_number(number).e_tag(tag).build())
            .collect();
        self.client
            .complete_multipart_upload()
            .bucket(&self.bucket)
            .key(key)
            .upload_id(upload_id)
            .multipart_upload(CompletedMultipartUpload::builder().set_parts(Some(parts)).build())
            .send()
            .await
            .map(|_| ())
            .map_err(StorageError::new)
    }

    /// Throws away the parts of an unfinished upload. Fine if there are none.
    pub async fn abandon_upload(&self, key: &str, upload_id: &str) -> Result<(), StorageError> {
        let result = self
            .client
            .abort_multipart_upload()
            .bucket(&self.bucket)
            .key(key)
            .upload_id(upload_id)
            .send()
            .await;
        match result {
            Err(error) if !is_missing_upload(&error) => Err(StorageError::new(error)),
            _ => Ok(()),
        }
    }

    /// The first bytes of a file.
    pub async fn beginning(&self, key: &str, length: usize) -> Result<Vec<u8>, StorageError> {
        let file = self
            .client
            .get_object()
            .bucket(&self.bucket)
            .key(key)
            .range(format!("bytes=0-{}", length - 1))
            .send()
            .await
            .map_err(StorageError::new)?;
        let bytes = file.body.collect().await.map_err(StorageError::new)?;
        Ok(bytes.into_bytes().to_vec())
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

fn is_missing_upload(error: &impl ProvideErrorMetadata) -> bool {
    error.code() == Some("NoSuchUpload")
}
