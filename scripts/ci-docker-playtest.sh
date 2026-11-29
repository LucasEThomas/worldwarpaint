#!/usr/bin/env bash
# Build the image and play two headless clients against that one port.
# Used by CI. Local `npm test` covers the same playtest without Docker.

set -euo pipefail

cd "$(dirname "$0")/.."

docker build -t worldwarpaint:ci .
docker rm -f worldwarpaint-ci >/dev/null 2>&1 || true
docker run -d --name worldwarpaint-ci -p 18080:8080 worldwarpaint:ci

cleanup() {
	docker rm -f worldwarpaint-ci >/dev/null 2>&1 || true
}
trap cleanup EXIT

for _ in $(seq 1 40); do
	if curl -fsS http://127.0.0.1:18080/healthz >/dev/null; then
		PLAYTEST_URL=http://127.0.0.1:18080 node scripts/ws-playtest.js
		exit 0
	fi
	sleep 1
done

echo "container did not become healthy" >&2
docker logs worldwarpaint-ci >&2 || true
exit 1
