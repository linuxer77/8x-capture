pub mod config;
pub mod error;
pub mod routes;
pub mod status;
pub mod storage;

use sqlx::PgPool;
use storage::Storage;

pub const VERSION: &str = env!("CARGO_PKG_VERSION");

pub static MIGRATOR: sqlx::migrate::Migrator = sqlx::migrate!();

#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub storage: Storage,
}
