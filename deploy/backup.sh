#!/usr/bin/env bash
#
# Dump the database to ./backups, compressed, and drop dumps older than the retention
# window. Designed to be safe to run from cron every night.
#
#   bash deploy/backup.sh
#
# Retention defaults to 14 days: RETENTION_DAYS=30 bash deploy/backup.sh

set -euo pipefail

cd "$(dirname "$0")/.."
# shellcheck source=deploy/env.sh
source deploy/env.sh

COMPOSE="docker compose -f docker-compose.prod.yml"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"

PGUSER_VALUE=$(require_env_value POSTGRES_USER)
PGDB_VALUE=$(env_value POSTGRES_DB); PGDB_VALUE="${PGDB_VALUE:-blackjack}"

mkdir -p "$BACKUP_DIR"
stamp=$(date +%Y%m%d-%H%M%S)
target="$BACKUP_DIR/blackjack-$stamp.sql.gz"

echo "==> Dumping $PGDB_VALUE to $target"
# --clean --if-exists makes the dump restorable over an existing database.
$COMPOSE exec -T postgres pg_dump \
  --username "$PGUSER_VALUE" \
  --dbname "$PGDB_VALUE" \
  --clean --if-exists --no-owner --no-privileges \
  | gzip -9 >"$target"

# A dump that failed halfway is worse than no dump, so check it looks complete.
if ! gzip -t "$target" 2>/dev/null; then
  echo "Backup is corrupt, removing it: $target" >&2
  rm -f "$target"
  exit 1
fi

echo "    wrote $(du -h "$target" | cut -f1)"

echo "==> Removing backups older than $RETENTION_DAYS days"
find "$BACKUP_DIR" -name 'blackjack-*.sql.gz' -type f -mtime "+$RETENTION_DAYS" -print -delete

echo "Most recent backups:"
ls -1sht "$BACKUP_DIR" | head -n 6
