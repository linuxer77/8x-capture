pub mod access;
pub mod agents;
pub mod auth;
pub mod comments;
pub mod config;
pub mod error;
pub mod issues;
pub mod notes;
pub mod projects;
pub mod routes;
pub mod status;
pub mod storage;
pub mod videos;
pub mod workspaces;

use std::sync::Arc;

use auth::Auth;
use notes::Ai;
use sqlx::PgPool;
use storage::Storage;

pub const VERSION: &str = env!("CARGO_PKG_VERSION");

pub static MIGRATOR: sqlx::migrate::Migrator = sqlx::migrate!();

#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub storage: Storage,
    pub auth: Arc<Auth>,
    pub ai: Arc<Ai>,
}
