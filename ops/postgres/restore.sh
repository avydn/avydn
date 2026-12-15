#!/bin/sh
# Restore a Postgres backup into the local/staging compose database (item 10 / issue #14).
# Run from the repo root:
#   CONFIRM_RESTORE=yes sh ops/postgres/restore.sh ./backups/novis-<stamp>.dump
# Automated verification on a throwaway database (no CONFIRM_RESTORE needed):
#   sh ops/postgres/restore.sh --verify ./backups/novis-<stamp>.dump
# Never point this at production without a fresh backup first.
set -eu

VERIFY_MODE=false
if [ "${1:-}" = "--verify" ]; then
  VERIFY_MODE=true
  shift
fi

if [ "$VERIFY_MODE" = false ]; then
  if [ "${CONFIRM_RESTORE:-}" != "yes" ]; then
    echo "Refusing to restore without CONFIRM_RESTORE=yes" >&2
    exit 1
  fi
fi

BACKUP_FILE="${1:-}"
if [ -z "$BACKUP_FILE" ] || [ ! -f "$BACKUP_FILE" ]; then
  echo "Usage: CONFIRM_RESTORE=yes sh ops/postgres/restore.sh <backup.dump>" >&2
  echo "   or: sh ops/postgres/restore.sh --verify <backup.dump>" >&2
  exit 1
fi

POSTGRES_USER_VAL="${POSTGRES_USER:-novis}"
POSTGRES_DB_VAL="${POSTGRES_DB:-novis}"

log() {
  echo "[$(date -Is)] $*" >&2
}

# --- Copy backup to container for all pg_restore/psql operations ---
STAMP="$(date +%s)"
CONTAINER_BACKUP="/tmp/novis-restore-$STAMP.dump"
log "Copying backup to container: $CONTAINER_BACKUP"
docker compose cp "$BACKUP_FILE" "postgres:$CONTAINER_BACKUP" >/dev/null \
  || { log "FAIL: Failed to copy backup to container"; exit 1; }

# Cleanup on exit
cleanup() {
  docker compose exec -T postgres rm -f "$CONTAINER_BACKUP" >/dev/null 2>&1 || true
}
trap cleanup EXIT

# --- Verify dump is readable first ---
log "Validating backup file: $BACKUP_FILE"
docker compose exec -T postgres pg_restore --list "$CONTAINER_BACKUP" >/dev/null 2>&1 \
  || { log "FAIL: Backup file is not a valid pg_dump custom format"; exit 1; }

if [ "$VERIFY_MODE" = true ]; then
  # --- Automated verification on throwaway database ---
  VERIFY_DB="novis_verify_$STAMP"
  # Drop the throwaway DB on the way out (success or failure) so a failed
  # verify never leaks a database behind.
  verify_cleanup() {
    docker compose exec -T postgres psql -U "$POSTGRES_USER_VAL" -d postgres -c "DROP DATABASE IF EXISTS $VERIFY_DB;" >/dev/null 2>&1 || true
  }
  verify_fail() {
    log "FAIL: $*"
    verify_cleanup
    exit 1
  }
  log "Creating throwaway database: $VERIFY_DB"
  docker compose exec -T postgres psql -U "$POSTGRES_USER_VAL" -d postgres -c "CREATE DATABASE $VERIFY_DB;" >/dev/null \
    || verify_fail "Could not create throwaway database $VERIFY_DB"

  # Restore into throwaway DB
  log "Restoring into $VERIFY_DB"
  docker compose exec -T postgres pg_restore \
    --clean --if-exists \
    -U "$POSTGRES_USER_VAL" \
    -d "$VERIFY_DB" "$CONTAINER_BACKUP" \
    || verify_fail "pg_restore into throwaway DB failed"

  # Verify core tables exist and are readable. A missing/unreadable table is a
  # hard failure (non-zero exit, CI-friendly); an empty table is only a WARN
  # so fresh/seedless databases still verify green.
  log "Verifying core tables..."
  TABLES="users students subscriptions parents"
  for t in $TABLES; do
    if ! COUNT=$(docker compose exec -T postgres psql -U "$POSTGRES_USER_VAL" -d "$VERIFY_DB" -t -A -c "SELECT count(*) FROM $t;" 2>/dev/null); then
      verify_fail "Table $t is missing or unreadable in restored dump"
    fi
    COUNT="$(printf '%s' "$COUNT" | tr -d '[:space:]')"
    if [ -z "$COUNT" ]; then
      verify_fail "Table $t returned no count in restored dump"
    elif [ "$COUNT" -eq 0 ]; then
      log "WARN: Table $t is empty (count=0)"
    else
      log "OK: Table $t has $COUNT rows"
    fi
  done

  # Verify schema integrity (check a few foreign keys work)
  log "Verifying referential integrity..."
  if docker compose exec -T postgres psql -U "$POSTGRES_USER_VAL" -d "$VERIFY_DB" -c \
    "SELECT count(*) FROM students s JOIN users u ON s.user_id = u.id;" >/dev/null 2>&1; then
    log "OK: users <-> students FK intact"
  else
    verify_fail "users <-> students FK check failed"
  fi
  if docker compose exec -T postgres psql -U "$POSTGRES_USER_VAL" -d "$VERIFY_DB" -c \
    "SELECT count(*) FROM subscriptions s JOIN users u ON s.user_id = u.id;" >/dev/null 2>&1; then
    log "OK: users <-> subscriptions FK intact"
  else
    verify_fail "users <-> subscriptions FK check failed"
  fi

  # Clean up throwaway DB
  log "Dropping throwaway database: $VERIFY_DB"
  verify_cleanup

  log "Verification completed successfully"
  echo "verified=$BACKUP_FILE"
else
  # --- Production restore (requires CONFIRM_RESTORE=yes) ---
  log "Restoring into production database: $POSTGRES_DB_VAL"
  docker compose exec -T postgres pg_restore \
    --clean --if-exists \
    -U "$POSTGRES_USER_VAL" \
    -d "$POSTGRES_DB_VAL" "$CONTAINER_BACKUP" \
    || { log "FAIL: pg_restore failed"; exit 1; }

  echo "restored=$BACKUP_FILE"
  echo "Next: verify one user can log in (POST /api/v1/auth/login)."
fi