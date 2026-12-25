use std::env;
use jsonwebtoken::{DecodingKey, EncodingKey};

pub struct Config {
    pub port: u16,
    pub database_path: String,
    pub jwt_encoding_key: EncodingKey,
    pub jwt_decoding_key: DecodingKey,
    pub daily_secret: String,
    pub cors_allowed_origins: Vec<String>,
    pub trust_proxy: bool,
}

impl Config {
    pub fn from_env() -> Self {
        let _ = dotenvy::dotenv();

        let port = env::var("PORT")
            .ok()
            .and_then(|v| v.parse::<u16>().ok())
            .unwrap_or(8080);

        let database_path = env::var("DATABASE_PATH")
            .unwrap_or_else(|_| "./data/game.db".to_string());

        let jwt_secret = env::var("JWT_SECRET")
            .expect("variável JWT_SECRET é obrigatória");
        assert!(
            jwt_secret.len() >= 16,
            "JWT_SECRET precisa ter pelo menos 16 caracteres"
        );

        let daily_secret = env::var("DAILY_SECRET")
            .expect("variável DAILY_SECRET é obrigatória");
        assert!(
            daily_secret.len() >= 16,
            "DAILY_SECRET precisa ter pelo menos 16 caracteres"
        );

        let cors_raw = env::var("CORS_ALLOWED_ORIGINS").unwrap_or_else(|_| {
            "http://localhost:5173,https://imobiliario-idle.yansdev.com.br".to_string()
        });
        if jwt_secret.len() < 32 || daily_secret.len() < 32 {
            tracing::warn!("JWT_SECRET/DAILY_SECRET abaixo de 32 caracteres — use segredos de 32+ bytes em produção");
        }
        if jwt_secret == daily_secret {
            tracing::warn!("JWT_SECRET e DAILY_SECRET são iguais — use segredos distintos em produção");
        }

        let trust_proxy = env::var("TRUST_PROXY")
            .map(|v| matches!(v.trim().to_ascii_lowercase().as_str(), "1" | "true" | "yes"))
            .unwrap_or(false);

        let cors_allowed_origins: Vec<String> = cors_raw
            .split(',')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect();

        let jwt_encoding_key = EncodingKey::from_secret(jwt_secret.as_bytes())
            .expect("JWT_SECRET inválido para EncodingKey");
        let jwt_decoding_key = DecodingKey::from_secret(jwt_secret.as_bytes())
            .expect("JWT_SECRET inválido para DecodingKey");

        Self {
            port,
            database_path,
            jwt_encoding_key,
            jwt_decoding_key,
            daily_secret,
            cors_allowed_origins,
            trust_proxy,
        }
    }
}
