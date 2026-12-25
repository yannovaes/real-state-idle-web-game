use std::time::{Duration, SystemTime, UNIX_EPOCH};

use argon2::{Argon2, PasswordHash, PasswordHasher, PasswordVerifier};
use axum::{
    Json,
    extract::{FromRequestParts, State},
    http::{header, request::Parts},
};
use jsonwebtoken::{Algorithm, Header, Validation, decode, encode};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{
    AppState,
    db::{DbError, UserRecord},
    error::ApiError,
};

const SESSION_TTL_SECS: u64 = 7 * 24 * 3600; // 7 dias

#[derive(Debug, Serialize, Deserialize)]
pub struct SessionClaims {
    pub sub: String,
    pub username: String,
    pub is_guest: bool,
    pub typ: String,
    pub iat: u64,
    pub exp: u64,
}

#[derive(Debug, Clone)]
pub struct AuthUser {
    pub user_id: String,
    #[allow(dead_code)]
    pub username: String,
    #[allow(dead_code)]
    pub is_guest: bool,
}

impl FromRequestParts<AppState> for AuthUser {
    type Rejection = ApiError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let auth_header = parts
            .headers
            .get(header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .ok_or(ApiError::Unauthorized("missing_authorization"))?;

        let token = auth_header
            .strip_prefix("Bearer ")
            .ok_or(ApiError::Unauthorized("invalid_authorization_scheme"))?;

        let claims = decode::<SessionClaims>(
            token,
            &state.cfg.jwt_decoding_key,
            &Validation::new(Algorithm::HS256),
        )
        .map_err(|_| ApiError::Unauthorized("invalid_or_expired_token"))?
        .claims;

        if claims.typ != "session" {
            return Err(ApiError::Unauthorized("wrong_token_type"));
        }

        Ok(AuthUser {
            user_id: claims.sub,
            username: claims.username,
            is_guest: claims.is_guest,
        })
    }
}

#[derive(Deserialize)]
pub struct RegisterReq {
    pub username: String,
    pub email: String,
    pub password: String,
    #[serde(default)]
    pub confirm_password: Option<String>,
}

#[derive(Deserialize)]
pub struct LoginReq {
    pub identifier: String,
    pub password: String,
}

#[derive(Serialize)]
pub struct UserPublic {
    pub id: String,
    pub username: String,
    pub is_guest: bool,
}

#[derive(Serialize)]
pub struct AuthResponse {
    pub token: String,
    pub user: UserPublic,
}

pub async fn register(
    State(state): State<AppState>,
    Json(req): Json<RegisterReq>,
) -> Result<Json<AuthResponse>, ApiError> {
    let username = req.username.trim().to_string();
    let email = req.email.trim().to_lowercase();

    if !is_valid_username(&username) {
        return Err(ApiError::BadRequest("invalid_username"));
    }
    if !is_valid_email(&email) {
        return Err(ApiError::BadRequest("invalid_email"));
    }
    if req.password.len() < 8 || req.password.len() > 128 {
        return Err(ApiError::BadRequest("invalid_password_length"));
    }
    if let Some(ref confirm) = req.confirm_password {
        if confirm != &req.password {
            return Err(ApiError::BadRequest("passwords_do_not_match"));
        }
    }

    let password_hash = hash_password_bounded(&state, req.password).await?;
    let user_id = Uuid::new_v4().to_string();
    let now = unix_now_secs();

    state
        .db
        .create_user(UserRecord {
            id: user_id.clone(),
            username: username.clone(),
            email: Some(email),
            password_hash: Some(password_hash),
            is_guest: false,
            created_at: now as i64,
        })
        .await
        .map_err(|e| match e {
            DbError::UniqueViolation(msg) => {
                if msg.contains("users.email") {
                    ApiError::Conflict("email_already_taken")
                } else {
                    ApiError::Conflict("username_already_taken")
                }
            }
            DbError::Other(err) => {
                tracing::error!("erro ao criar usuário: {err}");
                ApiError::Internal
            }
        })?;

    let token = issue_session_token(&state, &user_id, &username, false)?;
    Ok(Json(AuthResponse {
        token,
        user: UserPublic {
            id: user_id,
            username,
            is_guest: false,
        },
    }))
}

pub async fn login(
    State(state): State<AppState>,
    Json(req): Json<LoginReq>,
) -> Result<Json<AuthResponse>, ApiError> {
    let identifier = req.identifier.trim().to_string();
    if identifier.is_empty() || req.password.is_empty() || req.password.len() > 128 {
        return Err(ApiError::Unauthorized("invalid_credentials"));
    }

    let user = state
        .db
        .find_user_by_login(identifier)
        .await
        .map_err(|e| {
            tracing::error!("erro ao buscar usuário: {e:?}");
            ApiError::Internal
        })?
        .ok_or(ApiError::Unauthorized("invalid_credentials"))?;

    let stored_hash = user
        .password_hash
        .ok_or(ApiError::Unauthorized("invalid_credentials"))?;

    let valid = verify_password_bounded(&state, req.password, stored_hash).await?;
    if !valid {
        return Err(ApiError::Unauthorized("invalid_credentials"));
    }

    let token = issue_session_token(&state, &user.id, &user.username, user.is_guest)?;
    Ok(Json(AuthResponse {
        token,
        user: UserPublic {
            id: user.id,
            username: user.username,
            is_guest: user.is_guest,
        },
    }))
}

pub async fn guest(State(state): State<AppState>) -> Result<Json<AuthResponse>, ApiError> {
    let now = unix_now_secs();
    for _ in 0..5 {
        let user_id = Uuid::new_v4().to_string();
        let short_tag = &user_id[..8];
        let username = format!("Visitante_{short_tag}");

        match state
            .db
            .create_user(UserRecord {
                id: user_id.clone(),
                username: username.clone(),
                email: None,
                password_hash: None,
                is_guest: true,
                created_at: now as i64,
            })
            .await
        {
            Ok(()) => {
                let token = issue_session_token(&state, &user_id, &username, true)?;
                return Ok(Json(AuthResponse {
                    token,
                    user: UserPublic {
                        id: user_id,
                        username,
                        is_guest: true,
                    },
                }));
            }
            Err(DbError::UniqueViolation(_)) => continue,
            Err(DbError::Other(err)) => {
                tracing::error!("erro ao criar guest: {err}");
                return Err(ApiError::Internal);
            }
        }
    }
    Err(ApiError::Internal)
}

pub async fn me(
    State(state): State<AppState>,
    user: AuthUser,
) -> Result<Json<UserPublic>, ApiError> {
    let record = state
        .db
        .find_user_by_id(user.user_id)
        .await
        .map_err(|_| ApiError::Internal)?
        .ok_or(ApiError::Unauthorized("user_not_found"))?;

    Ok(Json(UserPublic {
        id: record.id,
        username: record.username,
        is_guest: record.is_guest,
    }))
}

fn issue_session_token(
    state: &AppState,
    user_id: &str,
    username: &str,
    is_guest: bool,
) -> Result<String, ApiError> {
    let now = unix_now_secs();
    let claims = SessionClaims {
        sub: user_id.to_string(),
        username: username.to_string(),
        is_guest,
        typ: "session".to_string(),
        iat: now,
        exp: now + SESSION_TTL_SECS,
    };

    encode(&Header::default(), &claims, &state.cfg.jwt_encoding_key)
        .map_err(|_| ApiError::Internal)
}

async fn hash_password_bounded(state: &AppState, password: String) -> Result<String, ApiError> {
    let _permit = tokio::time::timeout(Duration::from_secs(5), state.hash_sem.acquire())
        .await
        .map_err(|_| ApiError::ServiceUnavailable("server_busy"))?
        .map_err(|_| ApiError::Internal)?;

    tokio::task::spawn_blocking(move || {
        Argon2::default()
            .hash_password(password.as_bytes())
            .map(|h| h.to_string())
            .map_err(|_| ApiError::Internal)
    })
    .await
    .map_err(|_| ApiError::Internal)?
}

async fn verify_password_bounded(
    state: &AppState,
    password: String,
    stored_hash: String,
) -> Result<bool, ApiError> {
    let _permit = tokio::time::timeout(Duration::from_secs(5), state.hash_sem.acquire())
        .await
        .map_err(|_| ApiError::ServiceUnavailable("server_busy"))?
        .map_err(|_| ApiError::Internal)?;

    tokio::task::spawn_blocking(move || {
        let parsed = PasswordHash::new(&stored_hash).map_err(|_| ApiError::Internal)?;
        Ok(Argon2::default()
            .verify_password(password.as_bytes(), &parsed)
            .is_ok())
    })
    .await
    .map_err(|_| ApiError::Internal)?
}

fn is_valid_username(u: &str) -> bool {
    if !(3..=24).contains(&u.len()) {
        return false;
    }
    if u.starts_with('_') || u.starts_with('-') || u.ends_with('_') || u.ends_with('-') {
        return false;
    }
    if u.to_ascii_lowercase().starts_with("visitante_") {
        return false;
    }
    let all_allowed = u
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-');
    let has_letter = u.bytes().any(|b| b.is_ascii_alphabetic());
    all_allowed && has_letter
}

fn is_valid_email(e: &str) -> bool {
    if e.len() < 6 || e.len() > 120 || e.chars().any(char::is_whitespace) {
        return false;
    }
    let Some((local, domain)) = e.split_once('@') else {
        return false;
    };
    if local.is_empty() || local.len() > 64 || domain.contains('@') {
        return false;
    }
    if local.starts_with('.') || local.ends_with('.') || local.contains("..") {
        return false;
    }
    if !local.bytes().all(|b| {
        b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b'-' | b'+')
    }) {
        return false;
    }
    if domain.starts_with('.') || domain.ends_with('.') || domain.contains("..") {
        return false;
    }
    let labels: Vec<&str> = domain.split('.').collect();
    if labels.len() < 2 {
        return false;
    }
    let tld = labels.last().copied().unwrap_or("");
    if tld.len() < 2 || !tld.bytes().all(|b| b.is_ascii_alphabetic()) {
        return false;
    }
    labels.iter().all(|lbl| {
        !lbl.is_empty()
            && lbl.len() <= 63
            && !lbl.starts_with('-')
            && !lbl.ends_with('-')
            && lbl.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
    })
}

pub fn unix_now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("relógio do sistema anterior a 1970")
        .as_secs()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn argon2_hash_e_verify_funcionam() {
        let hash = Argon2::default()
            .hash_password(b"minha-senha-segura")
            .unwrap()
            .to_string();
        let parsed = PasswordHash::new(&hash).unwrap();
        assert!(Argon2::default().verify_password(b"minha-senha-segura", &parsed).is_ok());
        assert!(Argon2::default().verify_password(b"senha-errada", &parsed).is_err());
    }

    #[test]
    fn validacao_username_e_email_funciona() {
        assert!(is_valid_username("yandev"));
        assert!(is_valid_username("Player_01"));
        assert!(!is_valid_username("ab"));
        assert!(!is_valid_username("12345"));
        assert!(!is_valid_username("_yandev"));
        assert!(!is_valid_username("Visitante_abc123"));

        assert!(is_valid_email("yan@exemplo.com"));
        assert!(is_valid_email("yan.dev+1@sub.dominio.com.br"));
        assert!(!is_valid_email("sem-arroba.com"));
        assert!(!is_valid_email("a@b.c"));
        assert!(!is_valid_email("a..b@exemplo.com"));
        assert!(!is_valid_email("a@b@c.com"));
    }
}
