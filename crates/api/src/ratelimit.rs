use std::{
    collections::HashMap,
    net::{IpAddr, Ipv4Addr, SocketAddr},
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use axum::{
    extract::{ConnectInfo, Request, State},
    http::{HeaderValue, Method, header},
    middleware::Next,
    response::{IntoResponse, Response},
};

use crate::{AppState, error::ApiError};

const WINDOW: Duration = Duration::from_secs(60);
const MAX_TRACKED_KEYS: usize = 10_000;
const HARD_CAP_KEYS: usize = 20_000;

struct BucketEntry {
    window_start: Instant,
    count: u32,
}

#[derive(Clone, Default)]
pub struct RateLimiter {
    inner: Arc<Mutex<HashMap<(IpAddr, &'static str), BucketEntry>>>,
}

impl RateLimiter {
    pub fn new() -> Self {
        Self::default()
    }

    /// Retorna Ok(()) se permitido, ou Err(segundos_para_tentar_novamente).
    pub fn check(&self, ip: IpAddr, bucket: &'static str, limit: u32) -> Result<(), u64> {
        let now = Instant::now();
        let mut map = match self.inner.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };

        if map.len() > MAX_TRACKED_KEYS {
            map.retain(|_, v| now.duration_since(v.window_start) < WINDOW);
            if map.len() > HARD_CAP_KEYS {
                map.clear();
            }
        }

        let entry = map.entry((ip, bucket)).or_insert(BucketEntry {
            window_start: now,
            count: 0,
        });

        let elapsed = now.duration_since(entry.window_start);
        if elapsed >= WINDOW {
            entry.window_start = now;
            entry.count = 1;
            return Ok(());
        }

        if entry.count >= limit {
            let retry_after = WINDOW.saturating_sub(elapsed).as_secs().max(1);
            return Err(retry_after);
        }

        entry.count += 1;
        Ok(())
    }
}

pub async fn middleware(State(state): State<AppState>, req: Request, next: Next) -> Response {
    if req.method() != Method::OPTIONS {
        let path = req.uri().path();
        let (bucket, limit) = match path {
            "/api/auth/login" | "/api/auth/register" | "/api/auth/guest" => ("auth", 20),
            "/api/matches/start" | "/api/scores" => ("game", 40),
            _ => ("read", 120),
        };

        let ip = extract_client_ip(&req, state.cfg.trust_proxy);
        if let Err(retry_after) = state.rate_limiter.check(ip, bucket, limit) {
            tracing::warn!(%ip, bucket, path, "rate limit atingido");
            let mut res = ApiError::TooManyRequests("rate_limited").into_response();
            if let Ok(val) = HeaderValue::from_str(&retry_after.to_string()) {
                res.headers_mut().insert(header::RETRY_AFTER, val);
            }
            apply_security_headers(res.headers_mut());
            return res;
        }
    }

    let mut res = next.run(req).await;
    apply_security_headers(res.headers_mut());
    res
}

fn apply_security_headers(headers: &mut axum::http::HeaderMap) {
    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(header::X_FRAME_OPTIONS, HeaderValue::from_static("DENY"));
    headers.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("no-referrer"),
    );
}

fn extract_client_ip(req: &Request, trust_proxy: bool) -> IpAddr {
    if trust_proxy {
        for hdr in ["cf-connecting-ip", "fly-client-ip", "x-real-ip"] {
            if let Some(ip) = req
                .headers()
                .get(hdr)
                .and_then(|v| v.to_str().ok())
                .and_then(|s| s.trim().parse::<IpAddr>().ok())
            {
                return ip;
            }
        }
        if let Some(ip) = req
            .headers()
            .get("x-forwarded-for")
            .and_then(|v| v.to_str().ok())
            .and_then(|s| s.split(',').next())
            .and_then(|s| s.trim().parse::<IpAddr>().ok())
        {
            return ip;
        }
    }

    req.extensions()
        .get::<ConnectInfo<SocketAddr>>()
        .map(|ci| ci.0.ip())
        .unwrap_or(IpAddr::V4(Ipv4Addr::LOCALHOST))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rate_limiter_bloqueia_acima_do_limite() {
        let rl = RateLimiter::new();
        let ip = IpAddr::V4(Ipv4Addr::new(192, 0, 2, 10));
        assert!(rl.check(ip, "auth", 2).is_ok());
        assert!(rl.check(ip, "auth", 2).is_ok());
        assert!(rl.check(ip, "auth", 2).is_err());
        // Outro bucket continua independente
        assert!(rl.check(ip, "read", 2).is_ok());
    }
}
