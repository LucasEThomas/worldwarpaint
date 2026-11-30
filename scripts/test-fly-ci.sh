#!/usr/bin/env bash
# Exercises the skip/fail paths of the Fly scripts with a fake flyctl.
# Does not contact Fly and does not read a real token.

set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

log="$tmp/flyctl.log"
cat > "$tmp/flyctl" << 'EOF'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$FLYCTL_LOG"
cmd="$1"
if [ "$cmd" = "status" ]; then
	printf '%s\n' "${FLYCTL_STATUS_MSG:-ok}"
	exit "${FLYCTL_STATUS_CODE:-0}"
fi
if [ "$cmd" = "apps" ] && [ "$2" = "list" ]; then
	printf '%s\n' "${FLYCTL_LIST_MSG:-listed}"
	exit "${FLYCTL_LIST_CODE:-0}"
fi
if [ "$cmd" = "apps" ]; then
	printf '%s\n' "${FLYCTL_CREATE_MSG:-created}"
	exit "${FLYCTL_CREATE_CODE:-0}"
fi
if [ "$cmd" = "deploy" ]; then
	printf '%s\n' "${FLYCTL_DEPLOY_MSG:-deployed}"
	exit "${FLYCTL_DEPLOY_CODE:-0}"
fi
echo "unexpected flyctl command: $*" >&2
exit 99
EOF
chmod +x "$tmp/flyctl"

reset_log() {
	: > "$log"
}

assert_exit() {
	local expected="$1"
	shift
	set +e
	"$@" > "$tmp/stdout" 2> "$tmp/stderr"
	local actual=$?
	set -e
	if [ "$actual" -ne "$expected" ]; then
		echo "expected exit $expected, got $actual" >&2
		echo "--- stdout ---" >&2
		cat "$tmp/stdout" >&2
		echo "--- stderr ---" >&2
		cat "$tmp/stderr" >&2
		exit 1
	fi
}

assert_log_contains() {
	if ! grep -F -- "$1" "$log" >/dev/null; then
		echo "flyctl log missing: $1" >&2
		echo "--- log ---" >&2
		cat "$log" >&2
		exit 1
	fi
}

assert_log_excludes() {
	if grep -F -- "$1" "$log" >/dev/null; then
		echo "flyctl log should not contain: $1" >&2
		cat "$log" >&2
		exit 1
	fi
}

assert_stdout_contains() {
	if ! grep -F -- "$1" "$tmp/stdout" >/dev/null; then
		echo "stdout missing: $1" >&2
		cat "$tmp/stdout" >&2
		exit 1
	fi
}

assert_stderr_contains() {
	if ! grep -F -- "$1" "$tmp/stderr" >/dev/null; then
		echo "stderr missing: $1" >&2
		cat "$tmp/stderr" >&2
		exit 1
	fi
}

run_deploy() {
	env \
		PATH="$tmp:$PATH" \
		FLYCTL_LOG="$log" \
		FLY_API_TOKEN="${FLY_API_TOKEN:-}" \
		FLY_APP_NAME="${FLY_APP_NAME:-}" \
		FLY_ORG="${FLY_ORG:-personal}" \
		FLYCTL_LIST_MSG="${FLYCTL_LIST_MSG:-}" \
		FLYCTL_LIST_CODE="${FLYCTL_LIST_CODE:-0}" \
		FLYCTL_CREATE_MSG="${FLYCTL_CREATE_MSG:-}" \
		FLYCTL_CREATE_CODE="${FLYCTL_CREATE_CODE:-0}" \
		FLYCTL_STATUS_MSG="${FLYCTL_STATUS_MSG:-}" \
		FLYCTL_STATUS_CODE="${FLYCTL_STATUS_CODE:-0}" \
		FLYCTL_DEPLOY_CODE="${FLYCTL_DEPLOY_CODE:-0}" \
		bash "$root/scripts/fly-deploy.sh"
}

run_bootstrap() {
	env \
		PATH="$tmp:$PATH" \
		FLYCTL_LOG="$log" \
		FLY_API_TOKEN="${FLY_API_TOKEN:-}" \
		FLY_APP_NAME="${FLY_APP_NAME:-}" \
		FLY_ORG="${FLY_ORG:-personal}" \
		FLYCTL_LIST_MSG="${FLYCTL_LIST_MSG:-}" \
		FLYCTL_LIST_CODE="${FLYCTL_LIST_CODE:-0}" \
		FLYCTL_CREATE_MSG="${FLYCTL_CREATE_MSG:-}" \
		FLYCTL_CREATE_CODE="${FLYCTL_CREATE_CODE:-0}" \
		FLYCTL_STATUS_MSG="${FLYCTL_STATUS_MSG:-}" \
		FLYCTL_STATUS_CODE="${FLYCTL_STATUS_CODE:-0}" \
		FLYCTL_DEPLOY_CODE="${FLYCTL_DEPLOY_CODE:-0}" \
		bash "$root/scripts/fly-bootstrap.sh"
}

# Deploy skips cleanly when the secret is unset, and does not call flyctl.
reset_log
unset FLY_API_TOKEN || true
FLY_API_TOKEN=""
assert_exit 0 run_deploy
assert_stdout_contains "Skipping Fly deploy."
if [ -s "$log" ]; then
	echo "flyctl ran even though FLY_API_TOKEN was empty" >&2
	cat "$log" >&2
	exit 1
fi

# A missing app is created, then deployed as one Machine.
reset_log
FLY_API_TOKEN="test-token"
FLY_APP_NAME=""
FLYCTL_CREATE_CODE=0
FLYCTL_CREATE_MSG="New app created: worldwarpaint"
assert_exit 0 run_deploy
assert_log_contains "apps list --org personal"
assert_log_contains "apps create worldwarpaint --org personal"
assert_log_contains "status --app worldwarpaint"
assert_log_contains "deploy --remote-only --ha=false --yes --wait-timeout 5m"

# "already exists" still deploys. Status is printed even when it cannot see the app yet.
reset_log
FLYCTL_CREATE_CODE=1
FLYCTL_CREATE_MSG="Error: app worldwarpaint already exists"
FLYCTL_STATUS_CODE=1
FLYCTL_STATUS_MSG='Error: Could not find App "worldwarpaint"'
assert_exit 0 run_deploy
assert_stdout_contains "already exists"
assert_log_contains "status --app worldwarpaint"
assert_log_contains "deploy --remote-only --ha=false --yes --wait-timeout 5m"

# A taken name continues only when status shows the app is ours.
reset_log
FLYCTL_CREATE_CODE=1
FLYCTL_CREATE_MSG="Error: Validation failed: Name has already been taken"
FLYCTL_STATUS_CODE=0
FLYCTL_STATUS_MSG="running"
assert_exit 0 run_deploy
assert_log_contains "status --app worldwarpaint"
assert_log_contains "deploy --remote-only --ha=false"

# A globally taken name that status cannot see fails, and does not deploy.
reset_log
FLYCTL_CREATE_CODE=1
FLYCTL_CREATE_MSG="Error: name not available"
FLYCTL_STATUS_CODE=1
FLYCTL_STATUS_MSG='Error: Could not find App "worldwarpaint"'
assert_exit 1 run_deploy
assert_stderr_contains "FLY_APP_NAME"
assert_log_contains "status --app worldwarpaint"
assert_log_excludes "deploy --remote-only --ha=false"

# A real flyctl failure (auth, network) still fails the job.
reset_log
FLYCTL_CREATE_CODE=1
FLYCTL_CREATE_MSG="Error: unauthorized"
assert_exit 1 run_deploy
assert_log_excludes "deploy --remote-only --ha=false"

# Bootstrap refuses to run without the token.
reset_log
FLY_API_TOKEN=""
assert_exit 1 run_bootstrap
if [ -s "$log" ]; then
	echo "bootstrap called flyctl without a token" >&2
	cat "$log" >&2
	exit 1
fi

# "already exists" is this token's app, so bootstrap deploys.
reset_log
FLY_API_TOKEN="test-token"
FLY_APP_NAME=""
FLYCTL_CREATE_CODE=1
FLYCTL_CREATE_MSG="Error: app worldwarpaint already exists"
FLYCTL_STATUS_CODE=1
FLYCTL_STATUS_MSG='Error: Could not find App "worldwarpaint"'
assert_exit 0 run_bootstrap
assert_stdout_contains "already exists"
assert_log_contains "apps create worldwarpaint --org personal"
assert_log_contains "status --app worldwarpaint"
assert_log_contains "deploy --remote-only --ha=false --yes --wait-timeout 5m"

# A taken name continues only when status shows the app is ours.
reset_log
FLYCTL_CREATE_CODE=1
FLYCTL_CREATE_MSG="Error: Validation failed: Name has already been taken"
FLYCTL_STATUS_CODE=0
FLYCTL_STATUS_MSG="running"
assert_exit 0 run_bootstrap
assert_stdout_contains "already exists"
assert_log_contains "status --app worldwarpaint"
assert_log_contains "deploy --remote-only --ha=false"

# A globally taken name that status cannot see fails, and does not deploy.
reset_log
FLYCTL_CREATE_CODE=1
FLYCTL_CREATE_MSG="Error: name not available"
FLYCTL_STATUS_CODE=1
FLYCTL_STATUS_MSG='Error: Could not find App "worldwarpaint"'
assert_exit 1 run_bootstrap
assert_stderr_contains "FLY_APP_NAME"
assert_log_contains "status --app worldwarpaint"
assert_log_excludes "deploy --remote-only --ha=false"

# FLY_APP_NAME is the name status checks.
reset_log
FLY_APP_NAME="paint-dfw"
FLYCTL_CREATE_CODE=1
FLYCTL_CREATE_MSG="Error: Validation failed: Name has already been taken"
FLYCTL_STATUS_CODE=1
FLYCTL_STATUS_MSG='Error: Could not find App "paint-dfw"'
assert_exit 1 run_bootstrap
assert_log_contains "apps create paint-dfw --org personal"
assert_log_contains "status --app paint-dfw"
assert_log_excludes "deploy --remote-only --ha=false"
FLY_APP_NAME=""

# A fresh create also deploys.
reset_log
FLYCTL_CREATE_CODE=0
FLYCTL_CREATE_MSG="New app created: worldwarpaint"
assert_exit 0 run_bootstrap
assert_log_contains "apps create worldwarpaint --org personal"
assert_log_contains "deploy --remote-only --ha=false"

# An unexpected create error does not deploy.
reset_log
FLYCTL_CREATE_CODE=1
FLYCTL_CREATE_MSG="Error: organization not found"
assert_exit 1 run_bootstrap
assert_log_excludes "deploy --remote-only --ha=false"

echo "fly ci scripts ok"
