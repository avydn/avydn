#!/bin/sh
# Weekly restore-ability check for the newest Postgres backup (issue #30).
# Run by ops/systemd/novis-backup-verify.service (weekly timer); manual run:
#   sh ops/postgres/verify-backup.sh
# Picks the newest *.dump in BACKUP_DIR and verifies it via
# restore.sh --verify (throwaway DB, dropped afterwards). No dump at all is
# a hard failure (non-zero exit) so systemd OnFailure alerting fires.
# Env:
#   BACKUP_DIR   dump directory (default: /var/backups/novis; the systemd
#                unit sets it explicitly, restore.sh semantics unchanged)
#   RESTORE_SH   restore script override (default: sibling restore.sh) —
#                exists so the selection logic is testable without Docker
# Must run from the repo root (restore.sh uses `docker compose` discovery),
# which the systemd unit guarantees via WorkingDirectory.
set -eu

BACKUP_DIR="${BACKUP_DIR:-/var/backups/novis}"
RESTORE_SH="${RESTORE_SH:-$(dirname "$0")/restore.sh}"

log() {
  echo "[$(date -Is)] $*" >&2
}

# Newest *.dump by modification time (GNU find -printf; server is Debian).
# Filenames from backup.sh are novis-YYYYMMDD-HHMMSS.dump (no spaces), and
# `cut -d' ' -f2-` keeps any space in a path intact regardless.
DUMP=""
if [ -d "$BACKUP_DIR" ]; then
  DUMP="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name '*.dump' -printf '%T@ %p\n' 2>/dev/null | sort -nr | head -n 1 | cut -d' ' -f2-)"
fi

if [ -z "$DUMP" ]; then
  log "FAIL: no *.dump backup found in $BACKUP_DIR (nothing to verify)"
  exit 1
fi

log "Verifying newest backup: $DUMP"
exec sh "$RESTORE_SH" --verify "$DUMP"
