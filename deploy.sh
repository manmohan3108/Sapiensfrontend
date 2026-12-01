#!/usr/bin/env bash
# Pull and build the static frontend served directly by Nginx.

set -euo pipefail

PROJECT_DIR="/srv/apps/Sapiensfrontend"
PNPM_STORE="/srv/pnpm-store"
DEPLOY_BRANCH="main"

cd "$PROJECT_DIR"

# Serialize builds and publication on this VM.
exec 9>"$PROJECT_DIR/.git/frontend-deploy.lock"
flock -n 9 || { echo "Another frontend deployment is running."; exit 1; }

echo "Updating $DEPLOY_BRANCH..."
git pull --ff-only origin "$DEPLOY_BRANCH"

echo "Installing locked dependencies..."
pnpm install --frozen-lockfile --store-dir "$PNPM_STORE"

echo "Building the production frontend..."
mkdir -p /srv/releases/Sapiensfrontend
BUILD_DIR=$(mktemp -d /srv/releases/Sapiensfrontend/build.XXXXXX)
trap 'rm -rf -- "$BUILD_DIR"' EXIT
pnpm build --outDir "$BUILD_DIR"

test -s "$BUILD_DIR/index.html"

# Keep the live site available throughout the build. Publish assets first, then
# atomically replace the entry point. Retain old hashed assets for open tabs.
mkdir -p "$PROJECT_DIR/dist"
find "$BUILD_DIR" -mindepth 1 -maxdepth 1 ! -name index.html \
  -exec cp -a -- {} "$PROJECT_DIR/dist/" \;
mv -f -- "$BUILD_DIR/index.html" "$PROJECT_DIR/dist/index.html"

test -f "$PROJECT_DIR/dist/index.html"
echo "Deployment complete: https://awareai.in"
