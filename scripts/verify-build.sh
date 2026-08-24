#!/usr/bin/env bash
set -euo pipefail

# Does the build that was shipped answer at the URL?
#
#   ./scripts/verify-build.sh <health-url> <expected-build-id> [attempts] [delay]
#
# `scripts/deploy.sh` calls this after the container reports healthy. Until
# issue #28 the script read only `docker inspect -f "{{.State.Health.Status}}"`,
# which never touches the body, so a healthy previous image passed the deploy
# and the script printed `Live: ...`. That is the IMAGE_TAG defect of
# 2026-08-23 in another coat: one image shipped, another one running, success
# reported.
#
# It is a file of its own and not a block inside deploy.sh so that both answers
# can be proved without a droplet. `deploy.sh` builds, ships over SSH and
# restarts before it reaches the check, so a failure case inside it could only
# be watched by deploying. Here a stub HTTP server on a scratch port proves the
# match and the mismatch in one command each.
#
# WHY THE PUBLIC URL, AND NOT THE DROPLET OVER SSH
#
# deploy.sh ends with `Live: https://sheet.holisticagency.com`, so that URL is
# the claim the script makes. A read of the public URL is the same claim
# measured — it crosses DNS, TLS, Caddy, the Compose network and the container,
# which is every part that can serve a stale image. A read on the droplet with
# `docker exec` would depend on less and prove less: it would pass while Caddy
# routed the public name at a different container, which is a fault this project
# has already had once. The cost is that a DNS or TLS fault now fails a deploy
# that started a correct container. That is the right way round — the visitor
# sees the URL, not the container.
#
# It reads with curl, not jq. A deploy script needs docker, ssh, git and curl,
# and this must not add a fifth. This is the project's own deployment and not a
# service with a `vm-*` wrapper, so the rule against direct API calls does not
# reach it.

URL="${1:-}"
EXPECTED="${2:-}"
ATTEMPTS="${3:-12}"
DELAY="${4:-5}"

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'

if [ -z "$URL" ] || [ -z "$EXPECTED" ]; then
  # An empty expected build is a fault in the caller, not a failed deploy, and
  # it must never pass quietly: an empty string compared with an empty answer
  # matches and proves nothing. Exit 2 keeps the two apart.
  echo -e "${RED}verify-build.sh: usage: verify-build.sh <health-url> <expected-build-id> [attempts] [delay]${NC}" >&2
  echo -e "${RED}The expected build must not be empty. An empty comparison always passes.${NC}" >&2
  exit 2
fi

# The `build` field, whatever else the answer carries and in whatever order.
# `"builtAt"` cannot match, because the pattern needs a quote straight after
# `build`.
read_build() {
  sed -n 's/.*"build"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p'
}

echo -e "${YELLOW}Checking that $EXPECTED answers at $URL${NC}"

answered=''
state='never answered'

# Every attempt retries, because Caddy and Compose swap the container in a
# window of a few seconds and a check that cries wolf in that window gets
# ignored — which would put the original defect back. The loop keeps the reason
# of the last attempt, so the failure at the end names what really happened.
for i in $(seq 1 "$ATTEMPTS"); do
  # No -f. A 503 from the new image and silence from a broken route are two
  # different faults, and -f would report both as one. The status arrives on
  # its own last line instead, and the body stays readable.
  resp="$(curl -sS --max-time 10 -w $'\n%{http_code}' "$URL" 2>/dev/null || true)"
  code="${resp##*$'\n'}"
  body="${resp%$'\n'*}"
  answered="$(printf '%s' "$body" | read_build)"

  # curl writes 000 when it never got a status line, and writes nothing at all
  # when it cannot run. Both mean the same thing.
  if [ -z "$code" ] || [ "$code" = 000 ]; then
    # DNS, TLS, the proxy or the network. The container may still be starting.
    state='never answered'
    answered=''
    echo "  $i/$ATTEMPTS no answer yet"
  elif [ -z "$answered" ]; then
    # An answer with no build field comes from an image made before issue #28,
    # which is the previous image — exactly the fault this check exists for.
    state="answered with no build field, so it runs an image made before this check"
    echo "  $i/$ATTEMPTS HTTP $code, no build field"
  elif [ "$answered" != "$EXPECTED" ]; then
    state="answered $answered"
    echo "  $i/$ATTEMPTS HTTP $code, answered $answered, wanted $EXPECTED"
  elif [ "$code" != 200 ]; then
    # The right build, and it cannot open SQLite. A real failure, and it must
    # not read like a stale image.
    state="answered $answered with HTTP $code, so the shipped build is unhealthy"
    echo "  $i/$ATTEMPTS HTTP $code, answered $answered but not ok"
  else
    echo -e "${GREEN}$EXPECTED answered. The build that shipped is the build that runs.${NC}"
    exit 0
  fi

  # An `if`, not `[ ... ] && sleep`. Under `set -e` the second form makes the
  # last statement of the last pass exit 1, which is safe in a `for` loop today
  # and one edit away from ending the script before the report below.
  if [ "$i" -lt "$ATTEMPTS" ]; then sleep "$DELAY"; fi
done

echo -e "${RED}The shipped build does not answer at this URL.${NC}" >&2
echo -e "${RED}  shipped:  $EXPECTED${NC}" >&2
echo -e "${RED}  answered: ${answered:-none}${NC}" >&2
echo -e "${RED}  url:      $URL${NC}" >&2
echo -e "${RED}Tried for $((ATTEMPTS * DELAY))s. The URL $state.${NC}" >&2
echo -e "${RED}Do not report this deploy as live.${NC}" >&2
exit 1
