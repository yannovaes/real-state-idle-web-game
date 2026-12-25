use axum::{
    Json,
    extract::{Query, State},
};
use engine::GameMode;
use serde::{Deserialize, Serialize};

use crate::{
    AppState,
    auth::unix_now_secs,
    db::LeaderboardEntry,
    error::ApiError,
    matches::utc_date_from_unix,
};

#[derive(Deserialize)]
pub struct LeaderboardQuery {
    pub mode: Option<GameMode>,
    pub date: Option<String>,
    pub limit: Option<i64>,
}

#[derive(Serialize)]
pub struct LeaderboardRes {
    pub mode: GameMode,
    pub challenge_date: Option<String>,
    pub entries: Vec<LeaderboardEntry>,
}

pub async fn get_leaderboard(
    State(state): State<AppState>,
    Query(q): Query<LeaderboardQuery>,
) -> Result<Json<LeaderboardRes>, ApiError> {
    let mode = q.mode.unwrap_or(GameMode::Standard);
    let limit = q.limit.unwrap_or(50).clamp(1, 100);

    let challenge_date = match mode {
        GameMode::Standard | GameMode::Rush5m => None,
        GameMode::Daily => {
            let date = q
                .date
                .unwrap_or_else(|| utc_date_from_unix(unix_now_secs()));
            if !is_valid_yyyy_mm_dd(&date) {
                return Err(ApiError::BadRequest("invalid_date_format"));
            }
            Some(date)
        }
    };

    let entries = state
        .db
        .get_leaderboard(mode, challenge_date.clone(), limit)
        .await
        .map_err(|e| {
            tracing::error!("erro ao consultar leaderboard: {e:?}");
            ApiError::Internal
        })?;

    Ok(Json(LeaderboardRes {
        mode,
        challenge_date,
        entries,
    }))
}

fn is_valid_yyyy_mm_dd(s: &str) -> bool {
    let b = s.as_bytes();
    b.len() == 10
        && b[4] == b'-'
        && b[7] == b'-'
        && b[0..4].iter().all(|c| c.is_ascii_digit())
        && b[5..7].iter().all(|c| c.is_ascii_digit())
        && b[8..10].iter().all(|c| c.is_ascii_digit())
}
