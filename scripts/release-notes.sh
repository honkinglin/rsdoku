#!/usr/bin/env bash
# Prints the changelog of a version, followed by how to install it.
# Usage: scripts/release-notes.sh 0.1.0
set -euo pipefail
cd "$(dirname "$0")/.."

changes=$(awk -v heading="## $1" '/^## / { found = ($0 == heading); next } found' CHANGELOG.md)
if [[ -z "${changes//[[:space:]]/}" ]]; then
  echo "CHANGELOG.md has no section \"## $1\"" >&2
  exit 1
fi
printf '%s\n\n' "$changes"
cat scripts/install-notes.md
