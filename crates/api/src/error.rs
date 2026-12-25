use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde_json::json;

#[derive(Debug)]
pub enum ApiError {
    BadRequest(&'static str),
    Unauthorized(&'static str),
    Forbidden(&'static str),
    Conflict(&'static str),
    EngineVersionMismatch { expected: u32 },
    Unprocessable(&'static str),
    TooManyRequests(&'static str),
    ServiceUnavailable(&'static str),
    Internal,
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError::BadRequest(code) => {
                (StatusCode::BAD_REQUEST, Json(json!({ "error": code }))).into_response()
            }
            ApiError::Unauthorized(code) => {
                (StatusCode::UNAUTHORIZED, Json(json!({ "error": code }))).into_response()
            }
            ApiError::Forbidden(code) => {
                (StatusCode::FORBIDDEN, Json(json!({ "error": code }))).into_response()
            }
            ApiError::Conflict(code) => {
                (StatusCode::CONFLICT, Json(json!({ "error": code }))).into_response()
            }
            ApiError::EngineVersionMismatch { expected } => (
                StatusCode::CONFLICT,
                Json(json!({
                    "error": "engine_version_mismatch",
                    "expected": expected,
                })),
            )
                .into_response(),
            ApiError::Unprocessable(code) => (
                StatusCode::UNPROCESSABLE_ENTITY,
                Json(json!({ "error": code })),
            )
                .into_response(),
            ApiError::TooManyRequests(code) => (
                StatusCode::TOO_MANY_REQUESTS,
                Json(json!({ "error": code })),
            )
                .into_response(),
            ApiError::ServiceUnavailable(code) => (
                StatusCode::SERVICE_UNAVAILABLE,
                Json(json!({ "error": code })),
            )
                .into_response(),
            ApiError::Internal => (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "error": "internal_server_error" })),
            )
                .into_response(),
        }
    }
}
