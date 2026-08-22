#!/usr/bin/env bash
set -euo pipefail

# Build here, push to the registry, pull on the droplet. One command:
#
#   ./scripts/deploy.sh              build, push, then deploy
#   ./scripts/deploy.sh --no-build   deploy the tag that is already in the registry
#
# The droplet holds 957 MB of memory and no swap, which is not enough for
# `next build`. That is why the build stays here.

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || { echo -e "${RED}Error: command not found: $1${NC}" >&2; exit 1; }
}

require_cmd docker
require_cmd ssh

DEPLOY_HOST="${DEPLOY_HOST:-root@holisticagency.com}"
DEPLOY_PATH="${DEPLOY_PATH:-/opt/contact-sheet}"
BUILD=1

for arg in "$@"; do
  case "$arg" in
    --no-build) BUILD=0 ;;
    *) echo -e "${RED}Unknown option: $arg${NC}" >&2; exit 1 ;;
  esac
done

if [ "$BUILD" -eq 1 ]; then
  "$SCRIPT_DIR/publish-image.sh"
fi

echo -e "${GREEN}Deploying on $DEPLOY_HOST${NC}"
ssh "$DEPLOY_HOST" "cd $DEPLOY_PATH/deploy && docker compose pull && docker compose up -d --remove-orphans && docker compose ps"

echo -e "${YELLOW}Waiting for the health check...${NC}"
state=unknown
for _ in $(seq 1 20); do
  state="$(ssh "$DEPLOY_HOST" "docker inspect -f '{{.State.Health.Status}}' contact-sheet" 2>/dev/null || echo unknown)"
  echo "  $state"
  [ "$state" = "healthy" ] && break
  sleep 5
done

if [ "$state" != "healthy" ]; then
  echo -e "${RED}The container is not healthy. Logs:${NC}" >&2
  ssh "$DEPLOY_HOST" "docker logs --tail 40 contact-sheet" >&2
  exit 1
fi

echo -e "${GREEN}Live: https://sheet.holisticagency.com${NC}"
