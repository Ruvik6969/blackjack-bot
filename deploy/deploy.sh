#!/usr/bin/env bash
#
# Deploy or update the whole stack. Safe to run repeatedly.
#
#   bash deploy/deploy.sh            # pull latest code, rebuild, restart
#   bash deploy/deploy.sh --no-pull  # rebuild what is already checked out
#
# The old containers keep serving until the new images are built, so the window where
# the app is down is the few seconds it takes to swap them.

set -euo pipefail

cd "$(dirname "$0")/.."
# shellcheck source=deploy/env.sh
source deploy/env.sh

COMPOSE="docker compose -f docker-compose.prod.yml"

if [[ ! -f .env ]]; then
  echo "No .env found. Copy .env.production.example to .env and fill it in first." >&2
  exit 1
fi

# Fail early on placeholders rather than halfway through a deploy.
if grep -qE '^(BOT_TOKEN=123456789:AAExample|POSTGRES_PASSWORD=REPLACE_WITH|APP_DOMAIN=bj\.example\.com)' .env; then
  echo "Your .env still contains example values. Fill in the real ones before deploying." >&2
  exit 1
fi

if [[ "${1:-}" != "--no-pull" ]]; then
  echo "==> Fetching latest code"
  git pull --ff-only
fi

echo "==> Taking a database backup first"
if $COMPOSE ps --status running --services 2>/dev/null | grep -q '^postgres$'; then
  bash deploy/backup.sh || echo "    (backup skipped — database not reachable yet)"
else
  echo "    (first deploy — nothing to back up)"
fi

echo "==> Building images"
$COMPOSE build

echo "==> Starting services"
$COMPOSE up -d --remove-orphans

echo "==> Waiting for health checks"
deadline=$(( $(date +%s) + 180 ))
while :; do
  unhealthy=""
  for service in $($COMPOSE config --services); do
    container=$($COMPOSE ps -q "$service" 2>/dev/null || true)
    if [[ -z "$container" ]]; then
      unhealthy="$unhealthy $service"
      continue
    fi
    # Services without a health check report an empty status; those only need to be running.
    status=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$container" 2>/dev/null || echo unknown)
    case "$status" in
      healthy | running) ;;
      *) unhealthy="$unhealthy $service ($status)" ;;
    esac
  done

  if [[ -z "${unhealthy// /}" ]]; then
    echo "    all services healthy"
    break
  fi
  if (( $(date +%s) > deadline )); then
    echo "    still not healthy after 3 minutes:$unhealthy" >&2
    echo >&2
    $COMPOSE ps
    echo >&2
    echo "Recent logs:" >&2
    $COMPOSE logs --tail 40 >&2
    exit 1
  fi
  sleep 5
done

echo "==> Removing unused images"
docker image prune -f >/dev/null

echo
$COMPOSE ps
echo
APP_DOMAIN=$(env_value APP_DOMAIN)
API_DOMAIN=$(env_value API_DOMAIN)
echo "Mini App: https://${APP_DOMAIN}"
echo "API health: https://${API_DOMAIN}/api/health"
