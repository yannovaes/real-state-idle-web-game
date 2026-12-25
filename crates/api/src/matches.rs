use axum::{Json, extract::State};
use engine::{Action, ENGINE_VERSION, GameMode, GameStatus, constants::MAX_ACTIONS_RUSH_MATCH};
use hmac::{Hmac, KeyInit, Mac};
use std::time::Duration;
use jsonwebtoken::{Algorithm, Header, Validation, decode, encode};
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use uuid::Uuid;

use crate::{
    AppState,
    auth::{AuthUser, unix_now_secs},
    db::{DbError, NewScore, SeedClaim},
    error::ApiError,
};

type HmacSha256 = Hmac<Sha256>;
const MATCH_TTL_SECS: u64 = 48 * 3600; // 48h para concluir a partida

#[derive(Debug, Serialize, Deserialize)]
pub struct MatchClaims {
    pub sub: String,
    pub typ: String,
    pub match_id: String,
    pub mode: GameMode,
    pub challenge_date: Option<String>,
    pub seed_hex: String,
    pub engine_version: u32,
    pub iat: u64,
    pub exp: u64,
}

#[derive(Deserialize)]
pub struct StartMatchReq {
    pub mode: GameMode,
}

#[derive(Serialize)]
pub struct StartMatchRes {
    pub match_token: String,
    pub match_id: String,
    pub seed_hex: String,
    pub mode: GameMode,
    pub challenge_date: Option<String>,
    pub engine_version: u32,
}

#[derive(Deserialize)]
pub struct SubmitScoreReq {
    pub match_token: String,
    pub engine_version: u32,
    pub actions: Vec<Action>,
}

#[derive(Serialize)]
pub struct SubmitScoreRes {
    pub status: &'static str,
    pub match_id: String,
    pub final_net_worth_cents: i64,
    pub final_cycle: u16,
    pub outcome: GameStatus,
    pub actions_count: usize,
    pub stats: engine::state::RunStats,
}

fn ensure_mode_allowed(mode: GameMode, is_guest: bool) -> Result<(), ApiError> {
    if is_guest && matches!(mode, GameMode::Daily) {
        return Err(ApiError::Forbidden("guest_daily_forbidden"));
    }
    Ok(())
}

pub async fn start_match(
    State(state): State<AppState>,
    user: AuthUser,
    Json(req): Json<StartMatchReq>,
) -> Result<Json<StartMatchRes>, ApiError> {
    ensure_mode_allowed(req.mode, user.is_guest)?;
    let now = unix_now_secs();
    let max_attempts = match req.mode {
        GameMode::Daily => 1,
        GameMode::Standard | GameMode::Rush5m => 3,
    };

    let mut claimed: Option<(String, String, Option<String>)> = None;

    for _ in 0..max_attempts {
        let match_id = Uuid::new_v4().to_string();
        let (seed_u64, challenge_date) = match req.mode {
            GameMode::Standard | GameMode::Rush5m => (random_seed_u64(), None),
            GameMode::Daily => {
                let today = utc_date_from_unix(now);
                let seed = derive_daily_seed(&state.cfg.daily_secret, &today);
                (seed, Some(today))
            }
        };
        let seed_hex = format!("{seed_u64:016x}");

        match state
            .db
            .claim_seed(SeedClaim {
                user_id: user.user_id.clone(),
                seed_hex: seed_hex.clone(),
                match_id: match_id.clone(),
                mode: req.mode,
                challenge_date: challenge_date.clone(),
                created_at: now as i64,
            })
            .await
        {
            Ok(()) => {
                claimed = Some((match_id, seed_hex, challenge_date));
                break;
            }
            Err(DbError::UniqueViolation(_)) => {
                if matches!(req.mode, GameMode::Daily) {
                    return Err(ApiError::Conflict("daily_already_played"));
                }
                continue;
            }
            Err(DbError::Other(err)) => {
                tracing::error!("erro ao registrar seed da partida: {err}");
                return Err(ApiError::Internal);
            }
        }
    }

    let (match_id, seed_hex, challenge_date) =
        claimed.ok_or(ApiError::Conflict("seed_already_used"))?;
    let claims = MatchClaims {
        sub: user.user_id,
        typ: "match".to_string(),
        match_id: match_id.clone(),
        mode: req.mode,
        challenge_date: challenge_date.clone(),
        seed_hex: seed_hex.clone(),
        engine_version: ENGINE_VERSION,
        iat: now,
        exp: now + MATCH_TTL_SECS,
    };

    let match_token = encode(&Header::default(), &claims, &state.cfg.jwt_encoding_key)
        .map_err(|_| ApiError::Internal)?;

    Ok(Json(StartMatchRes {
        match_token,
        match_id,
        seed_hex,
        mode: req.mode,
        challenge_date,
        engine_version: ENGINE_VERSION,
    }))
}

pub async fn submit_score(
    State(state): State<AppState>,
    user: AuthUser,
    Json(req): Json<SubmitScoreReq>,
) -> Result<Json<SubmitScoreRes>, ApiError> {
    if req.engine_version != ENGINE_VERSION {
        return Err(ApiError::EngineVersionMismatch {
            expected: ENGINE_VERSION,
        });
    }
    if req.actions.is_empty() || req.actions.len() > MAX_ACTIONS_RUSH_MATCH {
        return Err(ApiError::Unprocessable("invalid_action_count"));
    }

    let claims = decode::<MatchClaims>(
        &req.match_token,
        &state.cfg.jwt_decoding_key,
        &Validation::new(Algorithm::HS256),
    )
    .map_err(|_| ApiError::Unauthorized("invalid_or_expired_match_token"))?
    .claims;
    if req.actions.len() > claims.mode.max_actions() {
        return Err(ApiError::Unprocessable("invalid_action_count"));
    }

    if claims.typ != "match" {
        return Err(ApiError::Unauthorized("wrong_token_type"));
    }
    if claims.sub != user.user_id {
        return Err(ApiError::Forbidden("match_owner_mismatch"));
    }
    ensure_mode_allowed(claims.mode, user.is_guest)?;
    if claims.engine_version != ENGINE_VERSION {
        return Err(ApiError::EngineVersionMismatch {
            expected: ENGINE_VERSION,
        });
    }

    let seed = u64::from_str_radix(&claims.seed_hex, 16)
        .map_err(|_| ApiError::BadRequest("invalid_seed"))?;
    let mode = claims.mode;
    let actions = req.actions;

    // Re-simulação autoritativa no servidor (limitada por semáforo contra sobrecarga de CPU)
    let _replay_permit = tokio::time::timeout(Duration::from_secs(5), state.replay_sem.acquire())
        .await
        .map_err(|_| ApiError::ServiceUnavailable("server_busy"))?
        .map_err(|_| ApiError::Internal)?;
    let summary = tokio::task::spawn_blocking(move || engine::replay(seed, mode, &actions))
        .await
        .map_err(|_| ApiError::Internal)?
        .map_err(|e| {
            tracing::warn!("replay rejeitado para match {}: {e}", claims.match_id);
            ApiError::Unprocessable("illegal_action_log")
        })?;

    let outcome_str = match summary.outcome {
        GameStatus::Won => "won",
        GameStatus::Lost => "lost",
        GameStatus::Bankrupt => "bankrupt",
        GameStatus::Active => return Err(ApiError::Unprocessable("match_not_finished")),
    };

    let score_id = Uuid::new_v4().to_string();
    let now = unix_now_secs();
    let match_id = claims.match_id.clone();

    state
        .db
        .insert_score(NewScore {
            id: score_id,
            match_id: claims.match_id,
            user_id: user.user_id,
            mode: claims.mode,
            challenge_date: claims.challenge_date,
            seed_hex: claims.seed_hex,
            final_net_worth: summary.final_net_worth_cents,
            final_cycle: summary.final_cycle as i64,
            outcome: outcome_str,
            actions_count: summary.actions_count as i64,
            created_at: now as i64,
        })
        .await
        .map_err(|e| match e {
            DbError::UniqueViolation(msg) => {
                if msg.contains("seed_hex") || msg.contains("user_id") {
                    ApiError::Conflict("seed_already_used")
                } else {
                    ApiError::Conflict("match_already_submitted")
                }
            }
            DbError::Other(err) => {
                tracing::error!("erro ao gravar score: {err}");
                ApiError::Internal
            }
        })?;

    Ok(Json(SubmitScoreRes {
        status: "accepted",
        match_id,
        final_net_worth_cents: summary.final_net_worth_cents,
        final_cycle: summary.final_cycle,
        outcome: summary.outcome,
        actions_count: summary.actions_count,
        stats: summary.stats,
    }))
}

fn random_seed_u64() -> u64 {
    let b = *Uuid::new_v4().as_bytes();
    let hi = u64::from_be_bytes(b[0..8].try_into().expect("8 bytes"));
    let lo = u64::from_be_bytes(b[8..16].try_into().expect("8 bytes"));
    hi ^ lo
}

pub fn derive_daily_seed(daily_secret: &str, date_yyyy_mm_dd: &str) -> u64 {
    let mut mac = HmacSha256::new_from_slice(daily_secret.as_bytes())
        .expect("HMAC aceita chave de qualquer tamanho");
    mac.update(date_yyyy_mm_dd.as_bytes());
    let bytes = mac.finalize().into_bytes();
    u64::from_be_bytes(bytes[..8].try_into().expect("SHA-256 possui 32 bytes"))
}

/// Converte timestamp Unix UTC para "YYYY-MM-DD" sem dependências externas (algoritmo de Hinnant).
pub fn utc_date_from_unix(unix_secs: u64) -> String {
    let z = (unix_secs / 86_400) as i64 + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = if m <= 2 { y + 1 } else { y };
    format!("{year:04}-{m:02}-{d:02}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn utc_date_exato_em_datas_conhecidas() {
        assert_eq!(utc_date_from_unix(0), "1970-01-01");
        assert_eq!(utc_date_from_unix(951_782_400), "2000-02-29");
        assert_eq!(utc_date_from_unix(1_798_070_400), "2026-12-24");
    }

    #[test]
    fn visitante_bloqueado_no_desafio_diario() {
        assert!(matches!(
            ensure_mode_allowed(GameMode::Daily, true),
            Err(ApiError::Forbidden("guest_daily_forbidden"))
        ));
        assert!(ensure_mode_allowed(GameMode::Daily, false).is_ok());
        assert!(ensure_mode_allowed(GameMode::Standard, true).is_ok());
        assert!(ensure_mode_allowed(GameMode::Rush5m, true).is_ok());
    }

    #[test]
    fn daily_seed_deterministica_e_unica_por_dia() {
        let a = derive_daily_seed("segredo-teste-1234", "2026-12-24");
        let b = derive_daily_seed("segredo-teste-1234", "2026-12-24");
        let c = derive_daily_seed("segredo-teste-1234", "2026-12-25");
        assert_eq!(a, b);
        assert_ne!(a, c);
    }
}
