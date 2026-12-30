use std::time::Duration;

use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};
use serde::{Deserialize, Serialize};
use sqlx::{PgConnection, PgPool};
use utoipa::ToSchema;
use uuid::Uuid;

use super::{
    jobs::{self, Failure, Job},
    owned, spend,
};
use crate::{
    AppState,
    auth::CurrentUser,
    config::ServiceConfig,
    error::{ApiError, ApiJson, ErrorBody},
    videos::discard_file,
};

/// Half an hour of speech is about 7 MB. The service accepts up to 25.
const MAX_AUDIO: i64 = 20_000_000;
const LONGEST_LINE: usize = 1000;

#[derive(Serialize, Deserialize, ToSchema, sqlx::Type)]
#[serde(rename_all = "lowercase")]
#[sqlx(type_name = "text", rename_all = "lowercase")]
pub enum TranscriptStatus {
    /// The sound hasn't arrived yet.
    Sending,
    Working,
    Ready,
    /// Nobody speaks.
    Silent,
    Failed,
}

#[derive(Serialize, ToSchema, sqlx::FromRow)]
pub struct Line {
    pub id: i64,
    pub start_ms: i32,
    pub end_ms: i32,
    pub text: String,
}

pub async fn status(db: &PgPool, video: Uuid) -> Result<Option<TranscriptStatus>, sqlx::Error> {
    sqlx::query_scalar("SELECT status FROM transcripts WHERE video_id = $1")
        .bind(video)
        .fetch_optional(db)
        .await
}

pub async fn lines(db: &PgPool, video: Uuid) -> Result<Vec<Line>, sqlx::Error> {
    sqlx::query_as(
        "SELECT id, start_ms, end_ms, text FROM transcript_lines WHERE video_id = $1
         ORDER BY start_ms, id",
    )
    .bind(video)
    .fetch_all(db)
    .await
}

#[derive(Deserialize, ToSchema)]
pub struct NewTranscript {
    /// Exact size of the sound file, in bytes.
    pub size: i64,
}

#[derive(Serialize, ToSchema)]
pub struct AudioLink {
    /// Where to send the sound file.
    pub url: String,
}

/// Ask for a transcript. The sound goes straight to storage first.
#[utoipa::path(
    post,
    path = "/v1/videos/{id}/transcript",
    params(("id" = Uuid, Path)),
    request_body = NewTranscript,
    responses(
        (status = 200, body = AudioLink),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
        (status = 422, body = ErrorBody),
    )
)]
pub async fn prepare_transcript(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
    ApiJson(input): ApiJson<NewTranscript>,
) -> Result<Json<AudioLink>, ApiError> {
    let video = owned(&state.db, id, user).await?;
    if state.ai.speech.is_none() {
        return Err(ApiError::NotFound);
    }
    if !(1..=MAX_AUDIO).contains(&input.size) {
        return Err(ApiError::Invalid {
            field: "size",
            code: "sound_invalid",
            message: "The sound in this video couldn't be prepared.",
        });
    }
    let waiting = sqlx::query(
        "INSERT INTO transcripts (video_id, status) VALUES ($1, 'sending')
         ON CONFLICT (video_id) DO UPDATE SET status = 'sending', created_at = now()
         WHERE transcripts.status NOT IN ('working', 'ready')",
    )
    .bind(id)
    .execute(&state.db)
    .await?;
    if waiting.rows_affected() == 0 {
        return Err(ApiError::Invalid {
            field: "transcript",
            code: "transcript_exists",
            message: "This video already has a transcript. Reload the page to see it.",
        });
    }
    let url = state
        .storage
        .signed_put(&video.audio_key(), Some(input.size), Duration::from_secs(10 * 60))
        .await?;
    Ok(Json(AudioLink { url }))
}

/// The sound has arrived, so start.
#[utoipa::path(
    post,
    path = "/v1/videos/{id}/transcript/start",
    params(("id" = Uuid, Path)),
    responses(
        (status = 202),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
        (status = 422, body = ErrorBody),
    )
)]
pub async fn start_transcript(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let video = owned(&state.db, id, user).await?;
    if state.storage.size(&video.audio_key()).await?.is_none() {
        return Err(ApiError::NotFound);
    }
    let mut change = state.db.begin().await?;
    let started = sqlx::query(
        "UPDATE transcripts SET status = 'working' WHERE video_id = $1 AND status = 'sending'",
    )
    .bind(id)
    .execute(&mut *change)
    .await?;
    // Asking twice starts it once.
    if started.rows_affected() == 0 {
        return Ok(StatusCode::ACCEPTED);
    }
    if !spend(&mut change, user, video.duration_ms.into(), 0).await? {
        return Err(ApiError::Invalid {
            field: "transcript",
            code: "transcript_limit",
            message: "You've used this month's 60 minutes of transcription.",
        });
    }
    jobs::add(&mut change, id, "transcript").await?;
    change.commit().await?;
    Ok(StatusCode::ACCEPTED)
}

/// Remove a video's transcript.
#[utoipa::path(
    delete,
    path = "/v1/videos/{id}/transcript",
    params(("id" = Uuid, Path)),
    responses((status = 204), (status = 401, body = ErrorBody), (status = 404, body = ErrorBody))
)]
pub async fn remove_transcript(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let video = owned(&state.db, id, user).await?;
    let mut change = state.db.begin().await?;
    sqlx::query("DELETE FROM jobs WHERE video_id = $1 AND kind = 'transcript'")
        .bind(id)
        .execute(&mut *change)
        .await?;
    sqlx::query("DELETE FROM transcripts WHERE video_id = $1")
        .bind(id)
        .execute(&mut *change)
        .await?;
    discard_file(&mut change, &video.audio_key()).await?;
    change.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize, ToSchema)]
pub struct LineChange {
    pub text: String,
}

/// Correct one line.
#[utoipa::path(
    patch,
    path = "/v1/videos/{id}/transcript/{line}",
    params(("id" = Uuid, Path), ("line" = i64, Path)),
    request_body = LineChange,
    responses(
        (status = 204),
        (status = 401, body = ErrorBody),
        (status = 404, body = ErrorBody),
        (status = 422, body = ErrorBody),
    )
)]
pub async fn correct_transcript(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path((id, line)): Path<(Uuid, i64)>,
    ApiJson(input): ApiJson<LineChange>,
) -> Result<StatusCode, ApiError> {
    owned(&state.db, id, user).await?;
    let text = one_line(&input.text);
    if text.is_empty() || text.chars().count() > LONGEST_LINE {
        return Err(ApiError::Invalid {
            field: "text",
            code: "line_invalid",
            message: "Use between 1 and 1000 characters.",
        });
    }
    let changed =
        sqlx::query("UPDATE transcript_lines SET text = $3 WHERE id = $2 AND video_id = $1")
            .bind(id)
            .bind(line)
            .bind(text)
            .execute(&state.db)
            .await?;
    if changed.rows_affected() == 0 { Err(ApiError::NotFound) } else { Ok(StatusCode::NO_CONTENT) }
}

fn one_line(text: &str) -> String {
    text.replace('\0', "").split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Speech to text, at a service that works like OpenAI's.
pub struct Speech {
    http: reqwest::Client,
    config: ServiceConfig,
}

#[derive(Deserialize)]
struct Heard {
    #[serde(default)]
    segments: Vec<Segment>,
    #[serde(default)]
    words: Vec<Word>,
}

#[derive(Deserialize)]
struct Word {
    start: f64,
    end: f64,
}

impl Heard {
    /// A segment's own times can be a second off, because they include the
    /// silence before it. Its first and last word are much closer.
    fn segments(self) -> Vec<Segment> {
        let Self { mut segments, words } = self;
        let counts: Vec<_> =
            segments.iter().map(|segment| segment.text.split_whitespace().count()).collect();
        // Not so in languages without spaces, which keep the rough times.
        if counts.iter().sum::<usize>() == words.len() {
            let mut rest = &words[..];
            for (segment, count) in segments.iter_mut().zip(counts) {
                let (own, after) = rest.split_at(count);
                if let [first, ..] = own {
                    segment.start = first.start;
                }
                if let [.., last] = own {
                    segment.end = last.end;
                }
                rest = after;
            }
        }
        segments
    }
}

#[derive(Deserialize)]
struct Segment {
    start: f64,
    end: f64,
    text: String,
    #[serde(default)]
    avg_logprob: f64,
    #[serde(default)]
    compression_ratio: f64,
    #[serde(default)]
    no_speech_prob: f64,
}

impl Segment {
    /// The model makes words up when nobody speaks. These are the signs it
    /// gives, with the limits its makers use.
    fn is_speech(&self) -> bool {
        let made_up = self.no_speech_prob > 0.6 && self.avg_logprob < -1.0;
        !made_up && self.compression_ratio <= 2.4 && self.text.chars().any(char::is_alphanumeric)
    }
}

impl Speech {
    pub fn new(config: ServiceConfig) -> Result<Self, String> {
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(180))
            .build()
            .map_err(|error| error.to_string())?;
        Ok(Self { http, config })
    }

    async fn listen(&self, sound: Vec<u8>) -> Result<Heard, Failure> {
        let file = reqwest::multipart::Part::bytes(sound)
            .file_name("sound.webm")
            .mime_str("audio/webm")?;
        let form = reqwest::multipart::Form::new()
            .part("file", file)
            .text("model", "whisper-large-v3-turbo")
            .text("response_format", "verbose_json")
            .text("timestamp_granularities[]", "segment")
            .text("timestamp_granularities[]", "word")
            .text("temperature", "0");
        let reply = self
            .http
            .post(format!("{}/audio/transcriptions", self.config.url))
            .bearer_auth(&self.config.key)
            .multipart(form)
            .send()
            .await?;
        let status = reply.status();
        if status.is_success() {
            return Ok(reply.json().await?);
        }
        // The answer could repeat what was said, so only its number is kept.
        Err(match status.as_u16() {
            400 | 413 | 415 | 422 => {
                tracing::error!(%status, "speech to text refused the sound");
                Failure::Final("failed")
            }
            _ => Failure::Again(format!("speech to text answered {status}")),
        })
    }
}

pub async fn work(state: &AppState, job: &Job) -> Result<(), Failure> {
    let speech = state.ai.speech.as_ref().ok_or(Failure::Final("failed"))?;
    let video = crate::videos::by_id(&state.db, job.video).await?;
    let sound = state.storage.beginning(&video.audio_key(), MAX_AUDIO as usize).await?;
    let heard = speech.listen(sound).await?;

    let ms = |seconds: f64| ((seconds * 1000.0) as i32).clamp(0, video.duration_ms);
    let segments = heard.segments();
    let lines: Vec<_> = segments.iter().filter(|segment| segment.is_speech()).collect();
    let mut change = state.db.begin().await?;
    if !job.finish(&mut change).await? {
        return Ok(());
    }
    for line in &lines {
        sqlx::query(
            "INSERT INTO transcript_lines (video_id, start_ms, end_ms, text)
             VALUES ($1, $2, $3, $4)",
        )
        .bind(video.id)
        .bind(ms(line.start))
        .bind(ms(line.end))
        .bind(one_line(&line.text))
        .execute(&mut *change)
        .await?;
    }
    sqlx::query("UPDATE transcripts SET status = $2 WHERE video_id = $1")
        .bind(video.id)
        .bind(if lines.is_empty() { "silent" } else { "ready" })
        .execute(&mut *change)
        .await?;
    discard_file(&mut change, &video.audio_key()).await?;
    change.commit().await?;
    Ok(())
}

pub async fn give_up(
    change: &mut PgConnection,
    video: Uuid,
    status: &str,
) -> Result<(), sqlx::Error> {
    let video = crate::videos::by_id(&mut *change, video).await?;
    sqlx::query("UPDATE transcripts SET status = $2 WHERE video_id = $1")
        .bind(video.id)
        .bind(status)
        .execute(&mut *change)
        .await?;
    // They didn't get it, so it doesn't count.
    spend(change, video.owner_id, -i64::from(video.duration_ms), 0).await?;
    discard_file(change, &video.audio_key()).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn made_up_lines_are_dropped() {
        let line = |text: &str, no_speech_prob, avg_logprob, compression_ratio| Segment {
            start: 0.0,
            end: 1.0,
            text: text.into(),
            avg_logprob,
            compression_ratio,
            no_speech_prob,
        };
        assert!(line("The total is wrong.", 0.1, -0.2, 1.2).is_speech());
        assert!(line("Quiet but clear.", 0.7, -0.4, 1.2).is_speech());
        assert!(!line("Thank you.", 0.9, -1.3, 0.8).is_speech());
        assert!(!line("no no no no no no no no", 0.1, -0.2, 3.0).is_speech());
        assert!(!line(" ... ", 0.1, -0.2, 1.0).is_speech());
    }
}
