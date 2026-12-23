#!/bin/sh
# Starts the app with an empty database of its own. The emails, with their
# sign-in codes, go to a log file that the tests read.
set -e
state=.wrangler/e2e
rm -rf "$state"
mkdir -p "$state"
npx wrangler d1 migrations apply DB --local --persist-to "$state"
exec npx wrangler dev --port "$PORT" --persist-to "$state" \
  --env-file .dev.vars.example >"$state/server.log" 2>&1
