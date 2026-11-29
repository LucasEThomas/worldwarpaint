#!/usr/bin/env bash
# Create the Fly app if needed, then deploy one Machine.
# `fly apps create` is not idempotent; "already exists" is treated as success.
# Requires FLY_API_TOKEN (an org-scoped deploy token). A missing token fails
# this script, because bootstrap was asked for explicitly.

set -euo pipefail

cd "$(dirname "$0")/.."

APP_NAME="${FLY_APP_NAME:-worldwarpaint}"
ORG="${FLY_ORG:-personal}"

if [ -z "${FLY_API_TOKEN:-}" ]; then
	echo "FLY_API_TOKEN is not set. Create an org deploy token and store it as a repository secret, then re-run Fly bootstrap." >&2
	exit 1
fi

set +e
create_out="$(flyctl apps create "$APP_NAME" --org "$ORG" 2>&1)"
create_code=$?
set -e

printf '%s\n' "$create_out"

if [ "$create_code" -ne 0 ]; then
	if printf '%s\n' "$create_out" | grep -Eqi 'already exists|already been taken|name not available'; then
		echo "Fly app ${APP_NAME} already exists. Continuing with deploy."
	else
		exit "$create_code"
	fi
fi

exec flyctl deploy --remote-only --ha=false "$@"
