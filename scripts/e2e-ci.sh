#!/usr/bin/env bash
# npm run e2e:ci: the end-to-end tests exactly as CI runs them. CI calls this script too,
# so a pass here means a pass there (review RA-1).
#
# The tests run on this machine, where the Supabase CLI and Docker can reach the local
# stack for set-up a player could never do (the service-role key, SQL as the database
# owner). Only the browser runs in Playwright's image for the pinned @playwright/test
# version: it has Chromium and every library it needs, so nothing here installs a browser
# or runs apt. The tests connect to it over Playwright's own remote protocol.
#
# Needs Docker and the local stack (npx supabase start). Extra arguments go to
# `playwright test`, for example: npm run e2e:ci -- e2e/progression.spec.ts
set -euo pipefail
cd "$(dirname "$0")/.."

version=$(node -p "require('./package.json').devDependencies['@playwright/test']")
image=${PLAYWRIGHT_IMAGE:-mcr.microsoft.com/playwright:v${version}-noble}
port=${PW_SERVER_PORT:-3333}
name="rps-e2e-browser-$$"

# The browser server runs as this user, from this checkout's own Playwright (mounted
# read-only), on the host's network so it reaches the game and the stack at 127.0.0.1.
docker run -d --rm --name "$name" --network host --ipc host --init \
  --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/work:ro" -w /work "$image" \
  node node_modules/playwright/cli.js run-server --port "$port" --host 127.0.0.1 >/dev/null
trap 'docker stop "$name" >/dev/null 2>&1 || true' EXIT

ready=
for _ in $(seq 1 60); do
  # Any HTTP answer means the server is listening; only a refused connection fails.
  if curl -s -o /dev/null "http://127.0.0.1:${port}/"; then ready=1; break; fi
  sleep 1
done
if [ -z "$ready" ]; then
  echo "The browser server in $image didn't start on port $port:" >&2
  docker logs "$name" >&2 || true
  exit 1
fi

PW_TEST_CONNECT_WS_ENDPOINT="ws://127.0.0.1:${port}/" npx playwright test "$@"
