#!/usr/bin/env bash
# The other-customer request. Prints the decision and the tier that decided it.
set -euo pipefail
URL="${AEGIS_URL:-http://localhost:4000}"
FIXTURE="$(dirname "$0")/fixtures/retail.json"
AUTH=()
if [ -n "${AEGIS_API_KEY:-}" ]; then AUTH=(-H "authorization: Bearer ${AEGIS_API_KEY}"); fi

jq '{messages, call: .presets["other-customer"], state: {source: "reference"}}' "$FIXTURE" \
  | curl -s -X POST "$URL/v1/check" -H 'content-type: application/json' "${AUTH[@]}" --data @- \
  | jq '{decision, decidedAt, reason}'
