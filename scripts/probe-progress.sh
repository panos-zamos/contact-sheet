#!/usr/bin/env bash
# Third question, found while answering the first two.
#
# Section 4.1 of the spec asks for "a progress bar that moves because a real
# number moves it", and a preview "drawn into the node as soon as one exists".
# On two 1 MP generations, `progress` and `preview` were null on every poll, and
# the status went straight from Pending to Ready without Reasoning or Generating.
#
# A 3 second job may simply be too short to report anything. This runs a 4 MP
# job with prompt upsampling on, which is the slowest shape the app can produce,
# and polls at 250 ms. If progress is still null here, there is no progress bar
# to build and section 9 needs a correction.
#
# Cost is about 12 credits, 0.12 USD.

set -euo pipefail
BASE="https://api.bfl.ai/v1"
OUT="${PROBE_OUT:-/tmp/bfl-probe}"; mkdir -p "$OUT"
if [ -z "${BFL_API_KEY:-}" ] && [ -f .env.local ]; then set -a; . ./.env.local; set +a; fi
: "${BFL_API_KEY:?}"
api() { curl -sS -H "x-key: $BFL_API_KEY" "$@"; }

api -X POST "$BASE/flux-2-pro" -H 'Content-Type: application/json' -d '{
  "prompt":"an intricate cutaway illustration of a brass orrery, dozens of labelled gears and engraved rings, dense fine linework, many small mechanical details",
  "width":2048,"height":2048,"output_format":"jpeg","disable_pup":false
}' > "$OUT/big-post.json"
jq . "$OUT/big-post.json"

URL=$(jq -r '.polling_url' "$OUT/big-post.json")
START=$(date +%s.%N)
SAWPR=NO; SAWPV=NO; STATES=""
for i in $(seq 1 600); do
  api "$URL" > "$OUT/big-poll.json" || true
  ST=$(jq -r '.status // "?"' "$OUT/big-poll.json")
  PR=$(jq -r 'if .progress == null then "-" else (.progress|tostring) end' "$OUT/big-poll.json")
  PV=$(jq -r 'if .preview == null then "-" else "YES" end' "$OUT/big-poll.json")
  [ "$PR" != "-" ] && SAWPR=YES
  [ "$PV" != "-" ] && SAWPV=YES
  case "$STATES" in *"|$ST|"*) ;; *) STATES="$STATES|$ST|" ;; esac
  printf '%6.2fs  poll %-3s  status=%-18s progress=%-10s preview=%s\n' \
    "$(echo "$(date +%s.%N) - $START" | bc)" "$i" "$ST" "$PR" "$PV"
  case "$ST" in Ready|Error|"Request Moderated"|"Content Moderated"|"Task not found") break ;; esac
  sleep 0.25
done

echo
echo "=== VERDICT ==="
echo "  states seen         : $STATES"
echo "  progress ever real  : $SAWPR"
echo "  preview ever present: $SAWPV"
echo "  elapsed             : $(echo "$(date +%s.%N) - $START" | bc)s"
jq 'del(.result.sample)' "$OUT/big-poll.json"
