#!/bin/bash
# Installs the tools and builds the website on Vercel, whose machines come
# without the WebAssembly target and wasm-pack. The commands are in vercel.json.
set -euo pipefail
cd "$(dirname "$0")/.."
# Vercel sets CARGO_HOME.
BIN="${CARGO_HOME:-$HOME/.cargo}/bin"
export PATH="$BIN:$PATH"

WASM_PACK=v0.15.2
WASM_PACK_SHA256=2de6f571dc0dcaa5e141930310b2ac63be16d93712f74897c110399a16203adf

install() {
  curl --proto '=https' --tlsv1.2 -fsSL https://sh.rustup.rs |
    sh -s -- -y --profile minimal --target wasm32-unknown-unknown
  local name="wasm-pack-$WASM_PACK-x86_64-unknown-linux-musl"
  local archive
  archive=$(mktemp)
  curl -fsSL -o "$archive" \
    "https://github.com/wasm-bindgen/wasm-pack/releases/download/$WASM_PACK/$name.tar.gz"
  echo "$WASM_PACK_SHA256  $archive" | sha256sum --check --quiet
  mkdir -p "$BIN"
  tar -xzf "$archive" -C "$BIN" --strip-components=1 "$name/wasm-pack"
  npm ci --prefix web
}

build() {
  # Turns on the visit counter, see web/src/visits.ts.
  export VITE_ON_VERCEL=1
  # Vercel says where its counter is, and may or may not add the prefix.
  export VITE_VERCEL_OBSERVABILITY_CLIENT_CONFIG="${VITE_VERCEL_OBSERVABILITY_CLIENT_CONFIG:-${VERCEL_OBSERVABILITY_CLIENT_CONFIG:-}}"
  npm run build --prefix web
}

"$1"
