#!/usr/bin/env bash
# Deploy worldwarpaint to Fly on push to master.
# Exits 0 without deploying when FLY_API_TOKEN is unset, and when the app
# does not exist yet (run scripts/fly-bootstrap.sh or the Fly bootstrap
# workflow first). Any other flyctl failure still fails the job.

set -euo pipefail

cd "$(dirname "$0")/.."

APP_NAME="${FLY_APP_NAME:-worldwarpaint}"

if [ -z "${FLY_API_TOKEN:-}" ]; then
	echo "FLY_API_TOKEN is not set. Skipping Fly deploy."
	exit 0
fi

set +e
status_out="$(flyctl status --app "$APP_NAME" 2>&1)"
status_code=$?
set -e

if [ "$status_code" -ne 0 ]; then
	if printf '%s\n' "$status_out" | grep -Eqi 'could not find|not found'; then
		echo "Fly app ${APP_NAME} does not exist yet. Skipping deploy."
		echo "Run the Fly bootstrap workflow after FLY_API_TOKEN is set."
		exit 0
	fi
	printf '%s\n' "$status_out" >&2
	exit "$status_code"
fi

exec flyctl deploy --remote-only --ha=false "$@"
