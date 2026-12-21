#!/bin/sh
# Daily Postgres backup for Novis (item 10 / issue #14).
# Run from the repo root against docker-compose.yml:
#   sh ops/postgres/backup.sh
# systemd timer: 02:00 daily (ops/systemd/novis-backup.timer)
# Before migrate: sh ops/postgres/backup.sh
# Env:
#   BACKUP_DIR        local backup directory (default: ./backups, systemd overrides to /var/backups/novis)
#   RETENTION_DAYS    local retention (default: 7)
#   MINIO_BACKUP_BUCKET  Object-storage bucket for off-server backup (default: novis-backups)
#   MINIO_ENDPOINT       Object-storage endpoint (default: storage:9000)
#   MINIO_ROOT_USER      Object-storage access key
#   MINIO_ROOT_PASSWORD  Object-storage secret key
#   MINIO_USE_SSL        Use HTTPS for MinIO (default: false)
#   ALERT_EMAIL          Email for failure alerts (optional, requires sendmail)
#   ALERT_WEBHOOK        Webhook URL for failure alerts (optional)
set -eu

# Dumps contain PII (users, students, parents, messages): never let them be
# world-readable. 077 makes new files 0600 and new dirs 0700 regardless of the
# caller's umask (systemd unit, deploy.sh, or a manual shell) - issue #130.
umask 077

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
POSTGRES_USER_VAL="${POSTGRES_USER:-novis}"
POSTGRES_DB_VAL="${POSTGRES_DB:-novis}"

# Off-server object-storage backup config
MINIO_BACKUP_BUCKET="${MINIO_BACKUP_BUCKET:-novis-backups}"
MINIO_ENDPOINT="${MINIO_ENDPOINT:-storage:9000}"
MINIO_ROOT_USER="${MINIO_ROOT_USER:-novisminio}"
MINIO_ROOT_PASSWORD="${MINIO_ROOT_PASSWORD:-novis_minio_secret}"
MINIO_USE_SSL="${MINIO_USE_SSL:-false}"

# Alerting (optional)
ALERT_EMAIL="${ALERT_EMAIL:-}"
ALERT_WEBHOOK="${ALERT_WEBHOOK:-}"

mkdir -p -m 700 "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
OUT="$BACKUP_DIR/novis-$STAMP.dump"

log() {
  echo "[$(date -Is)] $*" >&2
}

fail() {
  log "FAIL: $*"
  # Send alert if configured
  if [ -n "$ALERT_EMAIL" ] && command -v sendmail >/dev/null 2>&1; then
    printf "Subject: Novis Backup Failed\nTo: %s\n\nBackup failed at %s on %s\nError: %s\n" \
      "$ALERT_EMAIL" "$(date -Is)" "$(hostname)" "$*" | sendmail -t 2>/dev/null || true
  fi
  if [ -n "$ALERT_WEBHOOK" ] && command -v curl >/dev/null 2>&1; then
    curl -sS -X POST -H 'Content-Type: application/json' \
      -d "{\"text\":\"Novis backup failed: $*\"}" "$ALERT_WEBHOOK" >/dev/null 2>&1 || true
  fi
  exit 1
}

# Validate retention early so a typo (e.g. RETENTION_DAYS=seven) fails loudly
# with an alert instead of silently changing `find -mtime` semantics.
case "$RETENTION_DAYS" in
  ''|*[!0-9]*) fail "RETENTION_DAYS must be a non-negative integer (got: $RETENTION_DAYS)" ;;
esac

# Harden an existing backup directory too: `mkdir -m` only applies to newly
# created dirs, and older deployments created it 0755.
chmod 700 "$BACKUP_DIR" 2>/dev/null \
  || fail "Could not restrict permissions on backup directory: $BACKUP_DIR"

# --- 1. Create dump ---
log "Starting backup to $OUT"
# Pre-create the dump owner-only: the redirection below does not re-apply the
# umask to a file that already exists (e.g. a same-second re-run).
: > "$OUT"
chmod 600 "$OUT"
docker compose exec -T postgres pg_dump \
  -U "$POSTGRES_USER_VAL" \
  -d "$POSTGRES_DB_VAL" \
  -Fc > "$OUT" || fail "pg_dump failed"

# --- 2. Validate dump (not empty, valid pg_dump custom format) ---
if [ ! -s "$OUT" ]; then
  fail "Backup file is empty: $OUT"
fi

# Use pg_restore --list to verify the dump is readable (fast, no DB connection needed).
# Copy to container first since pg_restore runs inside the container.
CONTAINER_TMP="/tmp/novis-backup-validate-$STAMP.dump"
docker compose cp "$OUT" "postgres:$CONTAINER_TMP" >/dev/null \
  || fail "Failed to copy backup to container for validation"
docker compose exec -T postgres pg_restore --list "$CONTAINER_TMP" >/dev/null 2>&1 \
  || { docker compose exec -T postgres rm -f "$CONTAINER_TMP" >/dev/null 2>&1; fail "Backup file is not a valid pg_dump custom format: $OUT"; }
docker compose exec -T postgres rm -f "$CONTAINER_TMP" >/dev/null 2>&1

log "Backup validated: $(ls -lh "$OUT" | awk '{print $5}')"

# --- 3. Local retention ---
find "$BACKUP_DIR" -maxdepth 1 -name 'novis-*.dump' -mtime +"$RETENTION_DAYS" -delete
log "Local retention applied (keep $RETENTION_DAYS days)"

# --- 4. Off-server backup to object storage (S3-compatible) ---
# Run aws-cli from a container on the Docker network since storage:9000 is not exposed on host.
# Mount BACKUP_DIR so aws-cli can read the dump file.
# Unset proxy vars (uppercase) to bypass host proxy for internal Docker network.
# Resolve to an absolute path: `docker run -v` rejects relative host paths,
# and the default BACKUP_DIR (./backups) is relative.
# Image digest pinned 2026-12-15 (same pin as compose storage-init).
BACKUP_DIR_ABS="$(cd "$BACKUP_DIR" && pwd)"
export AWS_ACCESS_KEY_ID="$MINIO_ROOT_USER"
export AWS_SECRET_ACCESS_KEY="$MINIO_ROOT_PASSWORD"
export AWS_DEFAULT_REGION=us-east-1
# A shell function, not a command string: BACKUP_DIR is operator-configurable
# and may contain spaces or glob characters, which must stay inside a single
# quoted `-v` argument (issue #254).
aws_cli() {
  docker run --rm --network novis_default \
    -v "$BACKUP_DIR_ABS:/backup" \
    -e HTTP_PROXY= -e HTTPS_PROXY= \
    -e NO_PROXY=storage,minio,localhost,127.0.0.1 \
    -e AWS_ACCESS_KEY_ID -e AWS_SECRET_ACCESS_KEY -e AWS_DEFAULT_REGION \
    amazon/aws-cli@sha256:1afa1f6e3d188721ec4fb03bea56f7974e621f0e29adccffa0533fcd01f198ce \
    "$@"
}
# Determine protocol: only use https if MINIO_USE_SSL=true (case-insensitive)
case "${MINIO_USE_SSL}" in
  [Tt][Rr][Uu][Ee]) MINIO_PROTO="https" ;;
  *) MINIO_PROTO="http" ;;
esac
ENDPOINT_URL="${MINIO_PROTO}://$MINIO_ENDPOINT"
log "Uploading to object-storage bucket: $MINIO_BACKUP_BUCKET"

# Ensure bucket exists (created private by default; idempotent)
if ! aws_cli --endpoint-url "$ENDPOINT_URL" s3api head-bucket --bucket "$MINIO_BACKUP_BUCKET" >/dev/null 2>&1; then
  aws_cli --endpoint-url "$ENDPOINT_URL" s3 mb "s3://$MINIO_BACKUP_BUCKET" >/dev/null 2>&1 \
    || fail "bucket creation failed"
fi

# Remove any public ACL if accidentally set (best-effort; storage may not support ACLs)
aws_cli --endpoint-url "$ENDPOINT_URL" s3api put-bucket-acl --bucket "$MINIO_BACKUP_BUCKET" --acl private >/dev/null 2>&1 || true

# Upload with retention (storage governs its own lifecycle; we keep local retention only)
aws_cli --endpoint-url "$ENDPOINT_URL" s3 cp "/backup/novis-$STAMP.dump" "s3://$MINIO_BACKUP_BUCKET/" >/dev/null 2>&1 \
  || fail "upload to object storage failed"

log "Uploaded to object storage: $MINIO_BACKUP_BUCKET/novis-$STAMP.dump"

# --- 5. Output result ---
ls -l "$OUT"
echo "backup=$OUT"
log "Backup completed successfully"