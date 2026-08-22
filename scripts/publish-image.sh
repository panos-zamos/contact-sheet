#!/usr/bin/env bash
set -euo pipefail

# Builds the image here and pushes it to the registry. The droplet never builds.
# Follows the a-apps pattern in ../a-apps/scripts/publish-images.sh.

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || { echo -e "${RED}Error: command not found: $1${NC}" >&2; exit 1; }
}

require_cmd docker
require_cmd git

REGISTRY="${REGISTRY:-registry.digitalocean.com/holisticagency}"
IMAGE_TAG="${IMAGE_TAG:-latest}"
IMAGE="$REGISTRY/contact-sheet"

# A second, immovable tag. `latest` says what is running now; the commit tag is
# what you name when you have to go back to what was running before.
COMMIT_TAG="$(git -C "$REPO_ROOT" rev-parse --short HEAD)"
if [ -n "$(git -C "$REPO_ROOT" status --porcelain)" ]; then
  COMMIT_TAG="$COMMIT_TAG-dirty"
  echo -e "${YELLOW}Working tree is dirty. Tagging as $COMMIT_TAG${NC}"
fi

cd "$REPO_ROOT"

echo -e "${GREEN}Building $IMAGE:$IMAGE_TAG${NC}"
docker build -t "$IMAGE:$IMAGE_TAG" -t "$IMAGE:$COMMIT_TAG" .

echo -e "${YELLOW}Pushing...${NC}"
docker push "$IMAGE:$IMAGE_TAG"
docker push "$IMAGE:$COMMIT_TAG"

echo -e "${GREEN}Pushed $IMAGE:$IMAGE_TAG and $IMAGE:$COMMIT_TAG${NC}"
