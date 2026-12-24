#!/usr/bin/env bash
# Prints the version that all crates share.
set -euo pipefail
cd "$(dirname "$0")/.."

awk -F'"' '/^\[/ { shared = ($0 == "[workspace.package]") } shared && /^version *=/ { print $2 }' Cargo.toml
