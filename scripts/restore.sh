#!/usr/bin/env bash
# Restore a backup made by scripts/backup.sh into the database in .env.
# Usage: npm run restore -- backups/p2p-admin_2026-12-14_0200.tar.gz
# WARNING: replaces all current data and uploaded files.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -f .env ]; then set -a; . ./.env; set +a; fi
ARCHIVE="${1:?Give the backup .tar.gz to restore}"
: "${DATABASE_URL:?DATABASE_URL is not set}"
DB_URL="${DATABASE_URL%%\?*}"
UPLOAD_DIR="${UPLOAD_DIR:-./storage/uploads}"

read -r -p "This will REPLACE all data in the configured database and uploads. Type RESTORE to continue: " ok
[ "$ok" = "RESTORE" ] || { echo "Cancelled."; exit 1; }

TMP="$(mktemp -d)"
tar -xzf "$ARCHIVE" -C "$TMP"
DIR="$(find "$TMP" -mindepth 1 -maxdepth 1 -type d | head -1)"

echo "→ Restoring database"
pg_restore --clean --if-exists --no-owner --no-privileges --dbname="$DB_URL" "$DIR/database.dump"

if [ -f "$DIR/uploads.tar.gz" ]; then
  echo "→ Restoring uploaded files"
  mkdir -p "$UPLOAD_DIR"
  tar -xzf "$DIR/uploads.tar.gz" -C "$UPLOAD_DIR"
fi
rm -rf "$TMP"
echo "✓ Restore complete. Restart the app."
