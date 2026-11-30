#!/usr/bin/env bash
# Create the Fly app if needed, then deploy one Machine.
# Same create-if-missing rules as scripts/fly-deploy.sh, which is what a
# push to master runs. Requires FLY_API_TOKEN. A missing token fails this
# script, because bootstrap was asked for explicitly. The master deploy
# skips instead of failing when the secret is unset.

set -euo pipefail

cd "$(dirname "$0")/.."

if [ -z "${FLY_API_TOKEN:-}" ]; then
	echo "FLY_API_TOKEN is not set. Create an org deploy token and store it as a repository secret, then re-run Fly bootstrap." >&2
	exit 1
fi

exec bash "$(dirname "$0")/fly-deploy.sh" "$@"
