#!/usr/bin/env bash
# Deploy worldwarpaint to Fly on push to master.
# Exits 0 without calling flyctl when FLY_API_TOKEN is unset.
# When the token is set, creates the app if this token does not have it yet,
# then deploys one Machine. "already exists" continues. "already been taken"
# and "name not available" continue only when `flyctl status` can see the app.
# A name owned by someone else fails the job.

set -euo pipefail

cd "$(dirname "$0")/.."

APP_NAME="${FLY_APP_NAME:-worldwarpaint}"
ORG="${FLY_ORG:-personal}"

if [ -z "${FLY_API_TOKEN:-}" ]; then
	echo "FLY_API_TOKEN is not set. Skipping Fly deploy."
	exit 0
fi

set +e
create_out="$(flyctl apps create "$APP_NAME" --org "$ORG" 2>&1)"
create_code=$?
set -e

printf '%s\n' "$create_out"

if [ "$create_code" -ne 0 ]; then
	if printf '%s\n' "$create_out" | grep -Eqi 'already exists'; then
		echo "Fly app ${APP_NAME} already exists. Continuing with deploy."
	elif printf '%s\n' "$create_out" | grep -Eqi 'already been taken|name not available'; then
		set +e
		status_out="$(flyctl status --app "$APP_NAME" 2>&1)"
		status_code=$?
		set -e
		if [ "$status_code" -eq 0 ]; then
			echo "Fly app ${APP_NAME} already exists. Continuing with deploy."
		else
			echo "The Fly app name \"${APP_NAME}\" is not available to this token." >&2
			echo "A globally taken name owned by someone else cannot be deployed." >&2
			echo "Set FLY_APP_NAME to a free name, set that same name as app in fly.toml, and re-run." >&2
			printf '%s\n' "$create_out" >&2
			printf '%s\n' "$status_out" >&2
			exit 1
		fi
	else
		exit "$create_code"
	fi
fi

exec flyctl deploy --remote-only --ha=false "$@"
