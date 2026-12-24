#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

wasm-pack build crates/engine-wasm \
  --target web \
  --release \
  --out-dir ../../web/src/wasm

rm -f web/src/wasm/.gitignore
echo "WASM gerado em web/src/wasm/"
