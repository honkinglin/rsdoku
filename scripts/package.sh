#!/usr/bin/env bash
# Packs a program that is already built into dist/, and checks that it starts.
# Usage: scripts/package.sh aarch64-apple-darwin
set -euo pipefail
cd "$(dirname "$0")/.."

target=$1
version=$(scripts/version.sh)
program=rsdoku
[[ $target == *windows* ]] && program=rsdoku.exe

built=target/$target/release/$program
[[ $("$built" --version | tr -d '\r') == "rsdoku $version" ]]

name=rsdoku-v$version-$target
folder=target/package/$name
mkdir -p dist "$folder"
cp "$built" README.md README.zh-CN.md LICENSE-APACHE LICENSE-MIT "$folder"
if [[ $target == *windows* ]]; then
  (cd target/package && 7z a "../../dist/$name.zip" "$name")
else
  tar -czf "dist/$name.tar.gz" -C target/package "$name"
fi
