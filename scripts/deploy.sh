#!/usr/bin/env bash
set -euo pipefail

# Build here, ship to the droplet, restart, wait for the health check.
#
#   ./scripts/deploy.sh                 build and ship over SSH (default)
#   ./scripts/deploy.sh --no-build      ship the image already built here
#   ./scripts/deploy.sh --via registry  push to the registry, pull on the droplet
#
# The droplet holds 957 MB of memory and no swap, which is not enough for
# `next build`. That is the whole reason the build stays on this machine.
#
# SSH is the default because the DigitalOcean registry is on the Starter tier:
# one repository, and the a-apps stack already holds two. `docker save` over the
# existing SSH connection needs no subscription and no second account. The
# registry path is kept because it is one flag away if that tier ever changes.

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || { echo -e "${RED}Error: command not found: $1${NC}" >&2; exit 1; }
}
require_cmd docker
require_cmd ssh
require_cmd git
# The build check at the end reads the public URL. See scripts/verify-build.sh.
require_cmd curl

DEPLOY_HOST="${DEPLOY_HOST:-root@holisticagency.com}"
DEPLOY_PATH="${DEPLOY_PATH:-/opt/contact-sheet}"
REGISTRY="${REGISTRY:-registry.digitalocean.com/holisticagency}"
IMAGE_TAG="${IMAGE_TAG:-latest}"
# The name the deploy claims at the end, and the name the build check reads.
# One variable, so the claim and the measurement can never point at two sites.
PUBLIC_URL="${PUBLIC_URL:-https://sheet.holisticagency.com}"
BUILD=1
VIA=ssh

# Every call below shares one connection. A deploy that opened a new one each
# time tripped the default MaxStartups on the droplet and was refused for a few
# minutes, in the middle of a deploy.
SSH_CTL="/tmp/cs-deploy-$$.sock"
SSH_OPTS=(-o ControlMaster=auto -o "ControlPath=$SSH_CTL" -o ControlPersist=120)
on_exit() { ssh "${SSH_OPTS[@]}" -O exit "$DEPLOY_HOST" >/dev/null 2>&1 || true; }
trap on_exit EXIT
remote() { ssh "${SSH_OPTS[@]}" "$DEPLOY_HOST" "$@"; }

while [ $# -gt 0 ]; do
  case "$1" in
    --no-build) BUILD=0 ;;
    --via) shift; VIA="${1:-}" ;;
    *) echo -e "${RED}Unknown option: $1${NC}" >&2; exit 1 ;;
  esac
  # Guard this shift. An option that takes a value has already consumed the
  # last argument, so a bare `shift` here returns 1 and `set -e` stops the
  # script before the check below can print why. `./scripts/deploy.sh --via`
  # exited 1 with no output at all.
  if [ $# -gt 0 ]; then shift; fi
done

case "$VIA" in
  ssh)      IMAGE=contact-sheet ;;
  registry) IMAGE="$REGISTRY/contact-sheet" ;;
  *) echo -e "${RED}--via takes ssh or registry${NC}" >&2; exit 1 ;;
esac

# A second, immovable tag. `latest` says what runs now; the commit tag is what
# you name when you have to go back to what ran before.
COMMIT_TAG="$(git -C "$REPO_ROOT" rev-parse --short HEAD)"
if [ -n "$(git -C "$REPO_ROOT" status --porcelain)" ]; then
  COMMIT_TAG="$COMMIT_TAG-dirty"
  echo -e "${YELLOW}Working tree is dirty. Second tag: $COMMIT_TAG${NC}"
fi

# The same string goes into the image as the build identity, so the page says
# what the tag says. The droplet never builds, so this is the only moment a
# commit can reach the running site. See the ARG lines in the Dockerfile.
BUILT_AT="$(date -u +%Y-%m-%dT%H:%MZ)"

cd "$REPO_ROOT"

if [ "$BUILD" -eq 1 ]; then
  echo -e "${GREEN}Building $IMAGE:$IMAGE_TAG ($COMMIT_TAG, $BUILT_AT)${NC}"
  docker build \
    --build-arg "BUILD_ID=$COMMIT_TAG" \
    --build-arg "BUILT_AT=$BUILT_AT" \
    -t "$IMAGE:$IMAGE_TAG" -t "$IMAGE:$COMMIT_TAG" .
fi

# With --no-build the commit tag belongs to a commit that was never built, so
# ship only what is really here.
TAGS=("$IMAGE:$IMAGE_TAG")
if docker image inspect "$IMAGE:$COMMIT_TAG" >/dev/null 2>&1; then
  TAGS+=("$IMAGE:$COMMIT_TAG")
else
  echo -e "${YELLOW}No image tagged $COMMIT_TAG here. Shipping $IMAGE_TAG alone.${NC}"
fi

# What the shipped image says about itself.
#
# Not COMMIT_TAG. That comes from HEAD every time, and with --no-build the image
# on this machine was made from an older commit — the branch above says so and
# ships $IMAGE_TAG alone. A check against HEAD would then fail a correct deploy.
# The image is the truthful source, and it carries the answer: the runner stage
# of the Dockerfile turns the BUILD_ID argument into NEXT_PUBLIC_BUILD_ID, and
# that is the string /api/health answers.
#
# The image read here is the local one, on both paths, and that is correct
# because both paths send this exact image before the droplet starts it: `docker
# save | ssh 'docker load'` on the SSH path, `docker push` then `docker compose
# pull` on the registry path. A second machine that pushes the same tag between
# the push and the pull would beat this — and the check then fails, which is the
# answer that keeps the deploy honest.
SHIPPED_BUILD_ID="$(docker image inspect -f '{{range .Config.Env}}{{println .}}{{end}}' \
  "$IMAGE:$IMAGE_TAG" | sed -n 's/^NEXT_PUBLIC_BUILD_ID=//p' | head -1)"
if [ -z "$SHIPPED_BUILD_ID" ]; then
  # Stop before the droplet is touched. Every image the current Dockerfile makes
  # carries this variable, at worst as `unknown`, so an empty value means the
  # image predates the build identity and no deploy of it can be checked.
  echo -e "${RED}$IMAGE:$IMAGE_TAG carries no NEXT_PUBLIC_BUILD_ID.${NC}" >&2
  echo -e "${RED}Nothing was shipped. Build again without --no-build.${NC}" >&2
  exit 1
fi
echo -e "${GREEN}Shipping build $SHIPPED_BUILD_ID${NC}"

if [ "$VIA" = "ssh" ]; then
  echo -e "${GREEN}Shipping to $DEPLOY_HOST over SSH${NC}"
  # The tags travel in one archive, so the shared layers cross the wire once.
  docker save "${TAGS[@]}" \
    | gzip -1 \
    | ssh "${SSH_OPTS[@]}" "$DEPLOY_HOST" 'gunzip | docker load'
else
  echo -e "${GREEN}Pushing to $REGISTRY${NC}"
  for t in "${TAGS[@]}"; do docker push "$t"; done
  remote "cd $DEPLOY_PATH/deploy && IMAGE=$IMAGE IMAGE_TAG=$IMAGE_TAG docker compose pull"
fi

# The compose file travels with the image. Without this, a change to it is
# committed, looks deployed, and is not on the droplet, with nothing saying so.
echo -e "${GREEN}Sending the compose file${NC}"
scp "${SSH_OPTS[@]}" -q "$REPO_ROOT/deploy/docker-compose.yml" "$DEPLOY_HOST:$DEPLOY_PATH/deploy/docker-compose.yml"

echo -e "${GREEN}Restarting on $DEPLOY_HOST${NC}"
# No --remove-orphans. A one service stack has no orphan to remove, and the
# flag deletes every container Compose believes belongs to this project.
# IMAGE_TAG travels with IMAGE. Compose reads the shell environment before it
# reads `.env`, and the droplet `.env` pins `IMAGE_TAG=latest`. Without this
# line, `IMAGE_TAG=v2 ./scripts/deploy.sh` built and shipped v2, started the
# stale `latest`, and reported a successful deploy.
remote "cd $DEPLOY_PATH/deploy \
  && IMAGE=$IMAGE IMAGE_TAG=$IMAGE_TAG docker compose up -d \
  && docker image prune -f >/dev/null \
  && docker compose ps"

echo -e "${YELLOW}Waiting for the health check...${NC}"
# The whole wait runs inside one remote shell, not one connection per reading.
if ! remote 'for i in $(seq 1 24); do
      s=$(docker inspect -f "{{.State.Health.Status}}" contact-sheet 2>/dev/null || echo unknown)
      echo "  $s"
      [ "$s" = healthy ] && exit 0
      sleep 5
    done
    exit 1'; then
  echo -e "${RED}The container is not healthy. Last 40 log lines:${NC}" >&2
  remote "docker logs --tail 40 contact-sheet" >&2
  exit 1
fi

# A healthy container is not a deployed build. `docker inspect` reads the health
# status and never the body, so the previous image passes that wait as well as
# the new one does. This asks the public URL which build answers there.
if ! "$SCRIPT_DIR/verify-build.sh" "$PUBLIC_URL/api/health" "$SHIPPED_BUILD_ID"; then
  echo -e "${RED}Last 40 log lines:${NC}" >&2
  remote "docker logs --tail 40 contact-sheet" >&2
  exit 1
fi

echo -e "${GREEN}Live: $PUBLIC_URL${NC}"
