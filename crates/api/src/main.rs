mod auth;
mod config;
mod db;
mod error;
mod leaderboard;
mod matches;
mod ratelimit;

use std::{net::SocketAddr, sync::Arc};

use axum::{
    Json, Router,
    extract::DefaultBodyLimit,
    http::{HeaderValue, Method, header},
    routing::{get, post},
};
use serde_json::json;
use tokio::sync::Semaphore;
use tower_http::{cors::CorsLayer, trace::TraceLayer};

#[derive(Clone)]
pub struct AppState {
    pub cfg: Arc<config::Config>,
    pub db: db::DbHandle,
    pub hash_sem: Arc<Semaphore>,
    pub replay_sem: Arc<Semaphore>,
    pub rate_limiter: ratelimit::RateLimiter,
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt::init();

    let cfg = Arc::new(config::Config::from_env());
    let db = db::DbHandle::open(&cfg.database_path).expect("falha ao iniciar SQLite");

    let allowed_origins: Vec<HeaderValue> = cfg
        .cors_allowed_origins
        .iter()
        .map(|o| HeaderValue::from_str(o).expect("origem inválida em CORS_ALLOWED_ORIGINS"))
        .collect();

    let cors = CorsLayer::new()
        .allow_origin(allowed_origins)
        .allow_methods([Method::GET, Method::POST, Method::OPTIONS])
        .allow_headers([header::CONTENT_TYPE, header::AUTHORIZATION]);

    let state = AppState {
        cfg: cfg.clone(),
        db,
        hash_sem: Arc::new(Semaphore::new(4)),
        replay_sem: Arc::new(Semaphore::new(6)),
        rate_limiter: ratelimit::RateLimiter::new(),
    };

    let standard_routes = Router::new()
        .route(
            "/health",
            get(|| async {
                Json(json!({
                    "status": "ok",
                    "engine_version": engine::ENGINE_VERSION,
                }))
            }),
        )
        .route("/api/auth/register", post(auth::register))
        .route("/api/auth/login", post(auth::login))
        .route("/api/auth/guest", post(auth::guest))
        .route("/api/auth/me", get(auth::me))
        .route("/api/matches/start", post(matches::start_match))
        .route("/api/leaderboard", get(leaderboard::get_leaderboard))
        .layer(DefaultBodyLimit::max(8 * 1024));

    let scores_route = Router::new()
        .route("/api/scores", post(matches::submit_score))
        .layer(DefaultBodyLimit::max(256 * 1024));

    let app = Router::new()
        .merge(standard_routes)
        .merge(scores_route)
        .layer(axum::middleware::from_fn_with_state(
            state.clone(),
            ratelimit::middleware,
        ))
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(state);

    let addr = format!("0.0.0.0:{}", cfg.port);
    let listener = tokio::net::TcpListener::bind(&addr)
        .await
        .expect("falha ao abrir porta TCP");
    tracing::info!(
        "imobiliario-idle api v{} online em http://{addr}",
        engine::ENGINE_VERSION
    );

    axum::serve(listener, app.into_make_service_with_connect_info::<SocketAddr>())
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("erro no servidor HTTP");
}

async fn shutdown_signal() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };

    #[cfg(unix)]
    let terminate = async {
        if let Ok(mut sig) =
            tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
        {
            sig.recv().await;
        }
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
    tracing::info!("sinal de encerramento recebido — finalizando conexões e SQLite WAL...");
}
