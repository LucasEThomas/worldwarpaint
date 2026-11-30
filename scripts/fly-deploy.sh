#!/usr/bin/env bash
# Deploy worldwarpaint to Fly on push to master.
# Exits 0 without calling flyctl when FLY_API_TOKEN is unset.
# When the token is set, creates the app if this token does not have it yet,
# then deploys one Machine. Every flyctl command is non-interactive.
# "already exists" continues. "already been taken" and "name not available"
# continue only when `flyctl status` can see the app. A name owned by
# someone else fails the job.
# Markers of the form "=== flyctl ... ===" are the points to read in a log.

set -euo pipefail

cd "$(dirname "$0")/.."

APP_NAME="${FLY_APP_NAME:-worldwarpaint}"
ORG="${FLY_ORG:-personal}"

if [ -z "${FLY_API_TOKEN:-}" ]; then
	echo "FLY_API_TOKEN is not set. Skipping Fly deploy."
	exit 0
fi

echo "=== flyctl apps list --org ${ORG} ==="
set +e
list_out="$(flyctl apps list --org "$ORG" 2>&1)"
list_code=$?
set -e
printf '%s\n' "$list_out"
echo "=== flyctl apps list exit ${list_code} ==="
if [ "$list_code" -ne 0 ]; then
	echo "flyctl apps list failed." >&2
	exit "$list_code"
fi

# A missing app makes status fail. That is expected before create, so print
# it and continue. The exit line shows whether the app existed yet.
echo "=== flyctl status --app ${APP_NAME} (before create) ==="
set +e
status_out="$(flyctl status --app "$APP_NAME" 2>&1)"
status_code=$?
set -e
printf '%s\n' "$status_out"
echo "=== flyctl status (before create) exit ${status_code} ==="

echo "=== flyctl apps create ${APP_NAME} --org ${ORG} ==="
set +e
create_out="$(flyctl apps create "$APP_NAME" --org "$ORG" 2>&1)"
create_code=$?
set -e
printf '%s\n' "$create_out"
echo "=== flyctl apps create exit ${create_code} ==="

if [ "$create_code" -ne 0 ]; then
	if printf '%s\n' "$create_out" | grep -Eqi 'already exists'; then
		echo "Fly app ${APP_NAME} already exists. Continuing with deploy."
	elif printf '%s\n' "$create_out" | grep -Eqi 'already been taken|name not available'; then
		echo "=== flyctl status --app ${APP_NAME} (name taken) ==="
		set +e
		status_out="$(flyctl status --app "$APP_NAME" 2>&1)"
		status_code=$?
		set -e
		printf '%s\n' "$status_out"
		echo "=== flyctl status (name taken) exit ${status_code} ==="
		if [ "$status_code" -eq 0 ]; then
			echo "Fly app ${APP_NAME} already exists. Continuing with deploy."
		else
			echo "The Fly app name \"${APP_NAME}\" is not available to this token." >&2
			echo "A globally taken name owned by someone else cannot be deployed." >&2
			echo "Set FLY_APP_NAME to a free name, set that same name as app in fly.toml, and re-run." >&2
			exit 1
		fi
	else
		exit "$create_code"
	fi
fi

echo "=== flyctl status --app ${APP_NAME} (after create) ==="
set +e
status_out="$(flyctl status --app "$APP_NAME" 2>&1)"
status_code=$?
set -e
printf '%s\n' "$status_out"
echo "=== flyctl status (after create) exit ${status_code} ==="

# --yes accepts confirmations (no org picker, no "copy config" prompt).
# --wait-timeout bounds how long flyctl waits for the release.
echo "=== flyctl deploy --remote-only --ha=false --yes --wait-timeout 5m ==="
set +e
flyctl deploy --remote-only --ha=false --yes --wait-timeout 5m "$@"
deploy_code=$?
set -e
echo "=== flyctl deploy exit ${deploy_code} ==="

echo "=== flyctl status --app ${APP_NAME} (after deploy) ==="
set +e
status_out="$(flyctl status --app "$APP_NAME" 2>&1)"
status_code=$?
set -e
printf '%s\n' "$status_out"
echo "=== flyctl status (after deploy) exit ${status_code} ==="

exit "$deploy_code"
