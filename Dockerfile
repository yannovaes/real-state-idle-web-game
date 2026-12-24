FROM rust:bookworm AS builder
WORKDIR /app

COPY Cargo.toml Cargo.lock ./
COPY crates/engine/Cargo.toml crates/engine/
COPY crates/engine-wasm/Cargo.toml crates/engine-wasm/
COPY crates/api/Cargo.toml crates/api/

# Pré-compila dependências (cache de layers do Docker)
RUN mkdir -p crates/engine/src crates/engine-wasm/src crates/api/src && \
    echo "pub const ENGINE_VERSION: u32 = 1;" > crates/engine/src/lib.rs && \
    echo "" > crates/engine-wasm/src/lib.rs && \
    echo "fn main() {}" > crates/api/src/main.rs && \
    cargo build --release -p api && \
    rm -rf crates/engine/src crates/api/src

COPY crates/engine/src crates/engine/src
COPY crates/api/src crates/api/src
RUN touch crates/engine/src/lib.rs crates/api/src/main.rs && \
    cargo build --release -p api

FROM debian:bookworm-slim
RUN apt-get update && \
    apt-get install -y --no-install-recommends ca-certificates && \
    rm -rf /var/lib/apt/lists/* && \
    useradd -m -u 1001 appuser && \
    mkdir -p /data && \
    chown appuser:appuser /data

USER appuser
COPY --from=builder /app/target/release/api /usr/local/bin/api
ENV PORT=8080 \
    DATABASE_PATH=/data/game.db \
    RUST_LOG=info
EXPOSE 8080
CMD ["api"]
