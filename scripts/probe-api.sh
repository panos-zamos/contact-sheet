#!/usr/bin/env bash
# Settles the two open questions in mvp.md section 5.1 with real API calls.
#
#   1. Does the poll response carry the upsampled prompt in `details`?
#   2. Does `input_image` take base64 data, or a URL?
#
# Both answers change the data model, so this runs before any code is written.
# Cost is two generations at 1 MP, roughly 0.06 USD.
#
# Question 2 sends a downscaled 512 px image first. A full 1 MP JPEG is about
# 1.4 MB once base64 encoded, and a rejection at that size could mean "inline
# data is not supported" or simply "the body is too large". The small payload
# removes that ambiguity. A full-size retry runs only if the small one fails.
#
# Usage: ./scripts/probe-api.sh   (reads BFL_API_KEY from the environment or .env.local)

set -euo pipefail

BASE="https://api.bfl.ai/v1"
OUT="${PROBE_OUT:-/tmp/bfl-probe}"
mkdir -p "$OUT"

if [ -z "${BFL_API_KEY:-}" ] && [ -f .env.local ]; then
  set -a; . ./.env.local; set +a
fi
: "${BFL_API_KEY:?Set BFL_API_KEY or put it in .env.local}"

api() { curl -sS -H "x-key: $BFL_API_KEY" "$@"; }
hr()  { printf '\n\033[1m== %s ==\033[0m\n' "$1"; }

poll_until_done() {  # $1 = polling url, $2 = output file
  local url="$1"
  local out="$2"
  local st pr pv sawpr=0 sawpv=0
  for i in $(seq 1 240); do
    api "$url" > "$out" || true
    st=$(jq -r '.status // "?"' "$out")
    pr=$(jq -r 'if .progress == null then "-" else (.progress|tostring) end' "$out")
    pv=$(jq -r 'if .preview == null then "-" else "YES" end' "$out")
    [ "$pr" != "-" ] && sawpr=1
    [ "$pv" != "-" ] && sawpv=1
    printf '   poll %-3s status=%-18s progress=%-8s preview=%s\n' "$i" "$st" "$pr" "$pv"
    case "$st" in Ready|Error|"Request Moderated"|"Content Moderated"|"Task not found") break ;; esac
    sleep 0.5
  done
  printf '   >> progress was ever a real number: %s | preview ever present: %s\n' \
    "$([ $sawpr = 1 ] && echo YES || echo NO)" "$([ $sawpv = 1 ] && echo YES || echo NO)"
}

# ---------------------------------------------------------------------------
hr "0. Key check: GET /v1/credits"
api "$BASE/credits" | tee "$OUT/credits.json" | jq .

# ---------------------------------------------------------------------------
# Upsampling is left ON here on purpose. If `details` ever carries the effective
# prompt, this is the request that shows it. The app itself sets disable_pup.
if [ "${PROBE_REUSE:-0}" = "1" ] && [ -s "$OUT/source.jpg" ] && [ -s "$OUT/poll.json" ]; then
  hr "1. REUSING the earlier generation from $OUT (no new spend)"
  jq 'del(.result.sample)' "$OUT/poll.json"
else
hr "1. POST /v1/flux-2-pro  (disable_pup FALSE, to expose any upsampled prompt)"
api -X POST "$BASE/flux-2-pro" -H 'Content-Type: application/json' \
  -d '{"prompt":"a red enamel coffee pot on a white windowsill","width":1024,"height":1024,"seed":42,"output_format":"jpeg","disable_pup":false}' \
  | tee "$OUT/post1.json" | jq .

POLL=$(jq -r '.polling_url' "$OUT/post1.json")
poll_until_done "$POLL" "$OUT/poll.json"

hr "1a. Full poll payload, minus the signed URL"
jq 'del(.result.sample)' "$OUT/poll.json"

SAMPLE=$(jq -r '.result.sample // empty' "$OUT/poll.json")
[ -n "$SAMPLE" ] || { echo "No sample returned. Cannot continue to question 2."; exit 1; }
curl -sS -o "$OUT/source.jpg" "$SAMPLE"
fi

hr "2. Downscale for a small inline test"
python3 - "$OUT" <<'PY'
import sys, pathlib
from PIL import Image
out = pathlib.Path(sys.argv[1])
im = Image.open(out / "source.jpg").convert("RGB")
im.resize((512, 512), Image.LANCZOS).save(out / "small.jpg", quality=82)
print(f"full  {(out/'source.jpg').stat().st_size/1024:7.1f} KiB  {im.size}")
print(f"small {(out/'small.jpg').stat().st_size/1024:7.1f} KiB  (512, 512)")
PY

# Builds one request body and posts it. Prints whether the API accepted it.
try_edit() {  # $1 = label, $2 = image file, $3 = "datauri" | "bare"
  local label="$1"
  local img="$2"
  local form="$3"
  local file="$OUT/req-$label.json"
  python3 - "$img" "$form" "$file" <<'PY'
import sys, json, base64, pathlib
img, form, dest = sys.argv[1], sys.argv[2], sys.argv[3]
b64 = base64.b64encode(pathlib.Path(img).read_bytes()).decode()
value = b64 if form == "bare" else f"data:image/jpeg;base64,{b64}"
body = {"prompt": "make the coffee pot blue, keep everything else the same",
        "input_image": value, "seed": 7, "output_format": "jpeg", "disable_pup": True}
pathlib.Path(dest).write_text(json.dumps(body))
print(f"   input_image is {len(value)} chars ({len(value)/1024/1024:.2f} MiB)")
PY
  api -X POST "$BASE/flux-2-pro" -H 'Content-Type: application/json' \
    --data-binary "@$file" > "$OUT/res-$label.json" 2>&1 || true
  if jq -e '.polling_url' "$OUT/res-$label.json" >/dev/null 2>&1; then
    echo "   ACCEPTED"; return 0
  fi
  echo "   rejected:"; jq -c . "$OUT/res-$label.json" 2>/dev/null | head -c 400 || head -c 400 "$OUT/res-$label.json"; echo
  return 1
}

hr "2a. input_image as a data URI, 512 px"
WINNER=""
try_edit "small-datauri" "$OUT/small.jpg" datauri && WINNER="small-datauri"

if [ -z "$WINNER" ]; then
  hr "2b. input_image as bare base64, 512 px"
  try_edit "small-bare" "$OUT/small.jpg" bare && WINNER="small-bare"
fi

if [ -z "$WINNER" ]; then
  hr "2c. input_image as a data URI, full size (rules out a dimension minimum)"
  try_edit "full-datauri" "$OUT/source.jpg" datauri && WINNER="full-datauri"
fi

if [ -n "$WINNER" ]; then
  hr "2d. Polling the accepted edit"
  poll_until_done "$(jq -r '.polling_url' "$OUT/res-$WINNER.json")" "$OUT/epoll.json"
  jq 'del(.result.sample)' "$OUT/epoll.json"
fi

# ---------------------------------------------------------------------------
hr "ANSWERS"
echo "Q1  where does the effective prompt come back?"
jq -r '"    .details      = \(.details|tojson)"' "$OUT/poll.json" 2>/dev/null || true
jq -r '"    .result.prompt present: \(if .result.prompt then "YES" else "no" end)"' "$OUT/poll.json"
jq -r '"    .result.seed          : \(.result.seed // "absent")"' "$OUT/poll.json"
echo
echo "Q2  what does input_image accept?"
if [ -n "$WINNER" ]; then
  echo "    base64 accepted, via the \"$WINNER\" form"
else
  echo "    NO base64 form was accepted. input_image is probably a URL."
  echo "    That is survivable: /i/{imageId} is already a public route."
fi
echo
echo "Raw payloads: $OUT"
