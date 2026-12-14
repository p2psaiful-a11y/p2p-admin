#!/usr/bin/env bash
# Full backup of P2P Admin: PostgreSQL database + uploaded files.
# Usage: npm run backup        (reads DATABASE_URL, UPLOAD_DIR, BACKUP_DIR from .env)
# Schedule daily with cron, e.g.:  0 2 * * *  cd /var/www/p2p-admin && npm run backup >> backups/backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -f .env ]; then set -a; . ./.env; set +a; fi
: "${DATABASE_URL:?DATABASE_URL is not set}"
DB_URL="${DATABASE_URL%%\?*}"            # pg_dump does not accept ?schema=
UPLOAD_DIR="${UPLOAD_DIR:-./storage/uploads}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
KEEP="${BACKUP_KEEP_DAYS:-30}"
STAMP="$(TZ=Asia/Dhaka date +%Y-%m-%d_%H%M)"
OUT="$BACKUP_DIR/p2p-admin_$STAMP"
mkdir -p "$OUT"

echo "→ Dumping database"
pg_dump --format=custom --no-owner --no-privileges --file="$OUT/database.dump" "$DB_URL"

echo "→ Archiving uploaded files"
if [ -d "$UPLOAD_DIR" ]; then tar -czf "$OUT/uploads.tar.gz" -C "$UPLOAD_DIR" .; else echo "  (no uploads folder yet)"; fi

cat > "$OUT/README.txt" <<TXT
P2P Admin backup created $STAMP (Asia/Dhaka)
database.dump   PostgreSQL custom-format dump  (restore: npm run restore -- $OUT)
uploads.tar.gz  Uploaded attachments (UPLOAD_DIR)
TXT

tar -czf "$OUT.tar.gz" -C "$BACKUP_DIR" "$(basename "$OUT")" && rm -rf "$OUT"
echo "✓ Backup written to $OUT.tar.gz"

find "$BACKUP_DIR" -name 'p2p-admin_*.tar.gz' -mtime +"$KEEP" -delete 2>/dev/null || true
