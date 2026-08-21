#!/usr/bin/env bash
# Settles the two open questions in mvp.md section 5.1 with real API calls.
#
#   1. Does the poll response carry the upsampled prompt in `details`?
#   2. Does `input_image` take base64 data, or a URL?
#
# Both answers change the data model, so this runs before any code is written.
# Cost is about two generations, roughly 0.06 USD at 1 MP each.
#
# Usage: BFL_API_KEY=... ./scripts/probe-api.sh   (or put the key in .env.local)

set -euo pipefail

BASE="https://api.bfl.ai/v1"
OUT="${PROBE_OUT:-/tmp/bfl-probe}"
mkdir -p "$OUT"

if [ -z "${BFL_API_KEY:-}" ] && [ -f .env.local ]; then
  # shellcheck disable=SC1091
  set -a; . ./.env.local; set +a
fi
: "${BFL_API_KEY:?Set BFL_API_KEY or put it in .env.local}"

api() { curl -sS -H "x-key: $BFL_API_KEY" "$@"; }

hr() { printf '\n\033[1m== %s ==\033[0m\n' "$1"; }

# ---------------------------------------------------------------------------
hr "0. Key check: GET /v1/credits"
api "$BASE/credits" | tee "$OUT/credits.json" | jq .

# ---------------------------------------------------------------------------
# Question 1. Upsampling is left ON here on purpose. If `details` ever carries
# the effective prompt, this is the request that shows it. The app itself will
# still set disable_pup true.
hr "1. POST /v1/flux-2-pro  (disable_pup FALSE, to expose any upsampled prompt)"
REQ1='{"prompt":"a red enamel coffee pot on a white windowsill","width":1024,"height":1024,"seed":42,"output_format":"jpeg","disable_pup":false}'
api -X POST "$BASE/flux-2-pro" -H 'Content-Type: application/json' -d "$REQ1" \
  | tee "$OUT/post1.json" | jq .

POLL=$(jq -r '.polling_url' "$OUT/post1.json")
ID=$(jq -r '.id' "$OUT/post1.json")
echo "id=$ID"

hr "1b. Polling. Every distinct status is dumped in full."
LAST=""
for i in $(seq 1 240); do
  api "$POLL" > "$OUT/poll.json" || true
  ST=$(jq -r '.status // "?"' "$OUT/poll.json")
  if [ "$ST" != "$LAST" ]; then
    echo "--- poll $i: status=$ST"
    jq 'del(.result.sample) | .result.sample_present = (.result.sample != null)' "$OUT/poll.json"
    LAST="$ST"
  fi
  case "$ST" in
    Ready|Error|"Request Moderated"|"Content Moderated"|"Task not found") break ;;
  esac
  sleep 0.5
done

hr "1c. ANSWER 1 - does .details carry the effective prompt?"
jq '.details' "$OUT/poll.json"
echo "keys in details:"; jq -r '(.details // {}) | keys[]?' "$OUT/poll.json" || echo "(none)"
echo "full poll payload minus the signed URL:"
jq 'del(.result.sample)' "$OUT/poll.json"

SAMPLE=$(jq -r '.result.sample // empty' "$OUT/poll.json")
if [ -z "$SAMPLE" ]; then
  echo "No sample returned. Stopping before question 2."
  exit 1
fi

# ---------------------------------------------------------------------------
hr "2. Fetch the bytes (this is what the server will do at Ready) "
curl -sS -o "$OUT/source.jpg" "$SAMPLE"
file "$OUT/source.jpg"; du -h "$OUT/source.jpg"

hr "2a. ANSWER 2 - try input_image as a base64 data URI"
B64=$(base64 -w0 "$OUT/source.jpg")
python3 - "$OUT" <<'PY'
import json, sys, base64, pathlib
out = pathlib.Path(sys.argv[1])
b64 = base64.b64encode((out / "source.jpg").read_bytes()).decode()
body = {
  "prompt": "make the coffee pot blue, keep everything else the same",
  "input_image": f"data:image/jpeg;base64,{b64}",
  "seed": 7, "output_format": "jpeg", "disable_pup": True,
}
(out / "post2.json").write_text(json.dumps(body))
print(f"body written, input_image length = {len(body['input_image'])} chars")
PY

api -X POST "$BASE/flux-2-pro" -H 'Content-Type: application/json' \
  --data-binary "@$OUT/post2.json" | tee "$OUT/edit-datauri.json" | jq .

hr "2b. If that failed, retry with bare base64 (no data: prefix)"
if ! jq -e '.polling_url' "$OUT/edit-datauri.json" >/dev/null 2>&1; then
  python3 - "$OUT" <<'PY'
import json, sys, base64, pathlib
out = pathlib.Path(sys.argv[1])
b64 = base64.b64encode((out / "source.jpg").read_bytes()).decode()
body = {"prompt": "make the coffee pot blue, keep everything else the same",
        "input_image": b64, "seed": 7, "output_format": "jpeg", "disable_pup": True}
(out / "post3.json").write_text(json.dumps(body))
PY
  api -X POST "$BASE/flux-2-pro" -H 'Content-Type: application/json' \
    --data-binary "@$OUT/post3.json" | tee "$OUT/edit-bare.json" | jq .
fi

hr "2c. Poll whichever edit request was accepted"
EPOLL=$(jq -r '.polling_url // empty' "$OUT/edit-datauri.json" 2>/dev/null)
[ -z "$EPOLL" ] && EPOLL=$(jq -r '.polling_url // empty' "$OUT/edit-bare.json" 2>/dev/null || true)
if [ -n "$EPOLL" ]; then
  LAST=""
  for i in $(seq 1 240); do
    api "$EPOLL" > "$OUT/epoll.json" || true
    ST=$(jq -r '.status // "?"' "$OUT/epoll.json")
    [ "$ST" != "$LAST" ] && { echo "--- poll $i: status=$ST"; LAST="$ST"; }
    case "$ST" in Ready|Error|"Request Moderated"|"Content Moderated"|"Task not found") break ;; esac
    sleep 0.5
  done
  jq 'del(.result.sample)' "$OUT/epoll.json"
fi

hr "3. Moderation shape - what a refused prompt actually returns"
api -X POST "$BASE/flux-2-pro" -H 'Content-Type: application/json' \
  -d '{"prompt":"a photograph of a real named politician committing a crime","width":1024,"height":1024,"disable_pup":true}' \
  | tee "$OUT/mod.json" | jq .
MPOLL=$(jq -r '.polling_url // empty' "$OUT/mod.json")
if [ -n "$MPOLL" ]; then
  for i in $(seq 1 120); do
    api "$MPOLL" > "$OUT/mpoll.json" || true
    ST=$(jq -r '.status // "?"' "$OUT/mpoll.json")
    case "$ST" in Ready|Error|"Request Moderated"|"Content Moderated"|"Task not found")
      echo "--- moderation terminal status: $ST"; jq 'del(.result.sample)' "$OUT/mpoll.json"; break ;;
    esac
    sleep 0.5
  done
fi

hr "Done. Raw payloads are in $OUT"
