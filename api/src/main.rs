use std::{env, error::Error, net::Ipv6Addr, sync::Arc, time::Duration};

use capture_api::{
    AppState, MIGRATOR,
    auth::Auth,
    config::Config,
    notes::{self, Ai},
    routes, status,
    storage::Storage,
    videos,
};
use sqlx::postgres::PgPoolOptions;
use tokio::{net::TcpListener, signal};
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    dotenvy::dotenv().ok();

    match env::args().nth(1).as_deref() {
        None => serve().await,
        Some("openapi") => {
            println!("{}", routes::openapi().to_pretty_json()?);
            Ok(())
        }
        // Lets a browser test upload to storage without a public endpoint
        // that hands out upload links.
        Some("probe-upload-url") => {
            let storage = Storage::new(&Config::from_env()?.storage);
            println!(
                "{}",
                storage.signed_put("probe/browser.txt", None, Duration::from_secs(120)).await?
            );
            Ok(())
        }
        Some("allow-origins") => {
            let origins: Vec<String> = env::args().skip(2).collect();
            if origins.is_empty() {
                return Err("usage: capture-api allow-origins <origin>...".into());
            }
            Storage::new(&Config::from_env()?.storage).allow_origins(origins).await?;
            Ok(())
        }
        Some(other) => Err(format!("unknown command: {other}").into()),
    }
}

async fn serve() -> Result<(), Box<dyn Error>> {
    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into());
    tracing_subscriber::fmt().json().with_env_filter(filter).init();

    let config = Config::from_env()?;
    let db = PgPoolOptions::new()
        .max_connections(10)
        .acquire_timeout(Duration::from_secs(5))
        .connect(&config.database_url)
        .await?;
    MIGRATOR.run(&db).await?;
    status::record_start(&db).await?;

    let state = AppState {
        db: db.clone(),
        storage: Storage::new(&config.storage),
        auth: Arc::new(Auth::new(config.auth)?),
        ai: Arc::new(Ai::new(config.ai)?),
    };
    let cleanup = tokio::spawn(videos::run_cleanup(state.clone()));
    let jobs = tokio::spawn(notes::jobs::run(state.clone()));
    // Accepts IPv4 as well.
    let listener = TcpListener::bind((Ipv6Addr::UNSPECIFIED, config.port)).await?;
    tracing::info!(port = config.port, "listening");

    axum::serve(listener, routes::router(state)).with_graceful_shutdown(shutdown()).await?;
    cleanup.abort();
    jobs.abort();
    db.close().await;
    Ok(())
}

async fn shutdown() {
    let mut terminate =
        signal::unix::signal(signal::unix::SignalKind::terminate()).expect("SIGTERM handler");
    tokio::select! {
        _ = signal::ctrl_c() => {}
        _ = terminate.recv() => {}
    }
}
