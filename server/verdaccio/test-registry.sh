#!/usr/bin/env bash
# REQ-DEV-04 integration check against the running local registry.
#   1. An unpublished @modular-cli/* package returns 404 and causes no uplink request.
#   2. A third-party package is resolved through the uplink (public npm registry).
set -euo pipefail

REGISTRY="${REGISTRY:-http://localhost:48873}"
CONTAINER="${CONTAINER:-modular-cli-verdaccio}"
fail() { echo "FAIL: $*" >&2; exit 1; }

curl -fsS -o /dev/null "$REGISTRY/-/ping" || fail "registry not reachable at $REGISTRY; run 'task registry:up'"

since="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
name="never-published-$(date +%s)-$RANDOM"

status="$(curl -s -o /dev/null -w '%{http_code}' "$REGISTRY/@modular-cli%2f$name")"
[[ "$status" == "404" ]] || fail "@modular-cli/$name returned $status, expected 404"

sleep 1
if docker logs --since "$since" "$CONTAINER" 2>&1 | grep -F "making request" | grep -Fq "@modular-cli"; then
  fail "the registry queried an uplink for @modular-cli/$name"
fi
echo "ok: @modular-cli/$name -> 404, no uplink request"

status="$(curl -s -o /dev/null -w '%{http_code}' "$REGISTRY/is-number")"
[[ "$status" == "200" ]] || fail "third-party package is-number returned $status, expected 200"
echo "ok: is-number -> 200 through the uplink"
