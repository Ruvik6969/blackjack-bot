#!/usr/bin/env bash
#
# Restore the database from a dump made by backup.sh.
#
#   bash deploy/restore.sh backups/blackjack-20260818-030000.sql.gz
#
# This REPLACES the current contents of the database. It asks for confirmation and
# takes a safety dump of the current state before touching anything.

set -euo pipefail

cd "$(dirname "$0")/.."
source deploy/env.sh

COMPOSE="docker compose -f docker-compose.prod.yml"

dump="${1:-}"
if [[ -z "$dump" || ! -f "$dump" ]]; then
  echo "Usage: bash deploy/restore.sh <path-to-backup.sql.gz>" >&2
  echo >&2
  echo "Available backups:" >&2
  ls -1 backups/blackjack-*.sql.gz 2>/dev/null >&2 || echo "  (none)" >&2
  exit 1
fi

PGUSER_VALUE=$(require_env_value POSTGRES_USER)
PGDB_VALUE=$(env_value POSTGRES_DB); PGDB_VALUE="${PGDB_VALUE:-blackjack}"

echo "About to overwrite database '$PGDB_VALUE' with:"
echo "  $dump"
read -r -p "Type the database name to confirm: " answer
if [[ "$answer" != "$PGDB_VALUE" ]]; then
  echo "Cancelled." >&2
  exit 1
fi

echo "==> Taking a safety dump of the current state"
RETENTION_DAYS=9999 BACKUP_DIR=./backups/pre-restore bash deploy/backup.sh

echo "==> Stopping the API so nothing writes during the restore"
$COMPOSE stop backend

echo "==> Restoring"
gunzip -c "$dump" | $COMPOSE exec -T postgres psql \
  --username "$PGUSER_VALUE" \
  --dbname "$PGDB_VALUE" \
  --quiet

echo "==> Starting the API again"
$COMPOSE start backend

echo "Done. The dump taken before the restore is in ./backups/pre-restore."
