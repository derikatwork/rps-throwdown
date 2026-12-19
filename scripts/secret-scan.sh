#!/usr/bin/env bash
# npm run secrets: scan the whole git history for secrets with gitleaks, using the rules
# in .gitleaks.toml. CI runs this too (the secrets job), and the pre-commit hook runs it
# with --staged to scan only what is about to be committed (review RA-9).
#
# It uses gitleaks from PATH when there is one. Otherwise it builds the pinned version
# with Go into node_modules/.cache, once; Go checks the module against its checksum
# database, so no unverified binary is downloaded.
set -euo pipefail
cd "$(dirname "$0")/.."

version=8.30.1
cache="$PWD/node_modules/.cache/gitleaks-$version"
if command -v gitleaks >/dev/null 2>&1; then
  bin=$(command -v gitleaks)
elif [ -x "$cache/gitleaks" ]; then
  bin="$cache/gitleaks"
elif command -v go >/dev/null 2>&1; then
  echo "Building gitleaks v$version with Go (once)..." >&2
  GOBIN="$cache" go install "github.com/zricethezav/gitleaks/v8@v$version"
  bin="$cache/gitleaks"
else
  echo "No gitleaks on PATH and no Go to build it. Install gitleaks v$version: https://github.com/gitleaks/gitleaks#installing" >&2
  exit 2
fi

if [ "${1:-}" = "--staged" ]; then
  exec "$bin" git --pre-commit --staged --redact --no-banner -c .gitleaks.toml .
fi
exec "$bin" git --redact --no-banner -c .gitleaks.toml --log-opts="--all" .
