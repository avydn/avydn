#!/bin/sh
# Backup-first staging deploy for Novis.
#
# Runs the `novis-staging` skill order, unchanged:
#   backup -> compose up --build -d -> nginx config test + reload
#   -> prisma migrate deploy -> seed questions
#   -> health via the PUBLIC domain (never container ports).
#
# Two callers, same code path:
#   1. CI deploy (Deploy Staging workflow, .github/workflows/deploy-staging.yml).
#      It SSHes into the server checkout and runs this script from there; the
#      script itself syncs the checkout to the deployed SHA:
#        STAGING_DIR=/srv/novis-staging STAGING_HEALTH_URL=https://<domain> \
#          DEPLOY_REF=<sha> sh ops/staging/deploy.sh
#      Bootstrap caveat: the script starts from the server checkout's on-disk
#      copy, so a change to deploy.sh itself only takes effect from the NEXT
#      deploy run after it lands — the run whose `git checkout --force` brings
#      it in still executes the old copy (#19/#24).
#   2. A human on the server, from the checkout itself:
#        sh ops/staging/deploy.sh
#
# Never prints secrets; env values are only ever passed through to compose.
set -eu

STAGING_DIR="${STAGING_DIR:-/srv/novis-staging}"
DEPLOY_REF="${DEPLOY_REF:-HEAD}"
HEALTH_URL="${STAGING_HEALTH_URL:-}"
HEALTH_ATTEMPTS="${HEALTH_ATTEMPTS:-60}"
HEALTH_INTERVAL="${HEALTH_INTERVAL:-10}"
# Pre-backup database readiness (#246): bounded retries, then a DB-specific error.
DB_ATTEMPTS="${DB_ATTEMPTS:-60}"
DB_INTERVAL="${DB_INTERVAL:-5}"
ENV_FILE="${ENV_FILE:-.env.staging}"
# Tolerate a trailing slash so the caller's URL composes to /health, not //health.
HEALTH_URL="${HEALTH_URL%/}"

log() { echo "==> $*"; }

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

compose() {
  docker compose --env-file "$ENV_FILE" "$@"
}

# --- preconditions ------------------------------------------------------------

[ -n "$HEALTH_URL" ] ||
  fail "STAGING_HEALTH_URL is required (public staging domain, no trailing slash)"

[ -d "$STAGING_DIR/.git" ] || fail "no git checkout at STAGING_DIR=$STAGING_DIR"

cd "$STAGING_DIR"
[ -f "$ENV_FILE" ] ||
  fail "$ENV_FILE missing in $STAGING_DIR (copy $ENV_FILE.example and fill it, never commit)"

# Environment gate (AGENTS.md: never deploy from a local/unknown checkout).
[ -f ops/staging/env-detect.sh ] || fail "ops/staging/env-detect.sh is missing in this checkout"
detect="$(sh ops/staging/env-detect.sh 2>/dev/null || true)"
where="$(printf '%s\n' "$detect" | sed -n 's/^NOVIS_WHERE=//p')"
env_name="$(printf '%s\n' "$detect" | sed -n 's/^NOVIS_ENV=//p')"
[ "$where" = "server" ] ||
  fail "refusing to deploy: NOVIS_WHERE=${where:-unknown} (run ops/staging/env-detect.sh). Local checkouts never deploy."
[ "$env_name" = "staging" ] ||
  fail "refusing to deploy: NOVIS_ENV=${env_name:-unknown} (production needs human CONFIRM_PROD=yes and a separate script)"

if [ -n "$(git status --porcelain)" ]; then
  fail "staging checkout is dirty — commit/stash first (AGENTS.md: clean tree)"
fi

command -v docker >/dev/null 2>&1 || fail "docker is not available on this host"
command -v curl >/dev/null 2>&1 || fail "curl is not available on this host"

git fetch --quiet --tags --force origin
git cat-file -e "${DEPLOY_REF}^{commit}" 2>/dev/null ||
  git fetch --quiet origin "$DEPLOY_REF"

PREV_SHA="$(git rev-parse --short HEAD)"
git checkout --quiet --force "$DEPLOY_REF"
DEPLOY_SHA="$(git rev-parse HEAD)"

# Staging deploys main only (skill novis-staging). A rollback to an older main
# commit still passes this check; a rebased/feature commit does not.
if [ "${ALLOW_NON_MAIN:-0}" != "1" ] &&
  ! git merge-base --is-ancestor "$DEPLOY_SHA" origin/main 2>/dev/null; then
  git checkout --quiet --force "$PREV_SHA"
  fail "refusing to deploy: $DEPLOY_SHA is not on origin/main (rebase onto main, or set ALLOW_NON_MAIN=1 with human sign-off)"
fi

# Transparency (#19): when the deployed SHA lags origin/main — the
# CI-approved commit while a newer one already landed, or a manual
# rollback — say so explicitly instead of failing silently past it.
ORIGIN_MAIN_SHA="$(git rev-parse --verify --quiet origin/main 2>/dev/null || true)"
if [ -n "$ORIGIN_MAIN_SHA" ] && [ "$DEPLOY_SHA" != "$ORIGIN_MAIN_SHA" ]; then
  log "deploying $DEPLOY_SHA (main is $ORIGIN_MAIN_SHA)"
fi

log "deploy $PREV_SHA -> $DEPLOY_SHA (${DEPLOY_REF}) in $STAGING_DIR"

# --- 1. backup (mandatory before every migrate) --------------------------------

log "1/6 backup"
# backup.sh calls plain `docker compose` (no --env-file), so feed it the real
# POSTGRES_* from the staging env file instead of the compose defaults.
read_env_value() {
  sed -n "s/^[[:space:]]*$1=//p" "$ENV_FILE" | tail -n 1 | sed "s/^['\"]//; s/['\"]\$//"
}
POSTGRES_USER="${POSTGRES_USER:-$(read_env_value POSTGRES_USER)}"
POSTGRES_DB="${POSTGRES_DB:-$(read_env_value POSTGRES_DB)}"
# Same defaults as docker-compose.yml / backup.sh, so the readiness check below
# probes the DB the dump will actually use.
POSTGRES_USER="${POSTGRES_USER:-novis}"
POSTGRES_DB="${POSTGRES_DB:-novis}"
export POSTGRES_USER POSTGRES_DB
# backup.sh reads the rest from the environment (with dev defaults), so forward
# the staging values too — otherwise the pre-migrate backup would upload with
# the default MinIO credentials/endpoint instead of the staging ones.
for _bk_var in MINIO_ROOT_USER MINIO_ROOT_PASSWORD MINIO_ENDPOINT MINIO_BACKUP_BUCKET \
  MINIO_USE_SSL RETENTION_DAYS BACKUP_DIR ALERT_EMAIL ALERT_WEBHOOK; do
  _bk_val="$(read_env_value "$_bk_var")"
  if [ -n "$_bk_val" ]; then
    export "$_bk_var=$_bk_val"
  fi
  unset _bk_val
done
unset _bk_var

# Recover a stopped/crashed stack before the backup (#246). This deploy is what
# starts the stack, but the mandatory backup runs first and backup.sh needs
# postgres (pg_dump) and storage (off-server upload) on the compose network.
# Without this, `docker compose down` (or a crash / reboot without restart) left
# the deploy permanently stuck at the backup with nothing to bring it back up.
running_services="$(compose ps --status running --services 2>/dev/null || true)"
stack_was_up=0
if printf '%s\n' "$running_services" | grep -qx 'postgres' &&
  printf '%s\n' "$running_services" | grep -qx 'storage'; then
  stack_was_up=1
fi
if [ "$stack_was_up" -eq 0 ]; then
  log "stack is not fully up (postgres/storage) — starting them for the backup; the backup is taken from the recovered DB BEFORE migrating"
fi
compose up -d postgres storage ||
  fail "could not start postgres (the database) / storage for the pre-migrate backup (check: docker compose --env-file $ENV_FILE logs postgres storage)"

wait_postgres() {
  i=0
  while [ "$i" -lt "$DB_ATTEMPTS" ]; do
    if compose exec -T postgres pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; then
      log "postgres ready (attempt $((i + 1)))"
      return 0
    fi
    i=$((i + 1))
    sleep "$DB_INTERVAL"
  done
  fail "postgres did not become ready after $((DB_ATTEMPTS * DB_INTERVAL))s — the DATABASE failed to start, so the pre-migrate backup was not attempted (check: docker compose --env-file $ENV_FILE logs postgres)"
}
wait_postgres

# storage has no compose healthcheck; storage-init already retries the S3
# endpoint until it can create/head the bucket, and is idempotent once ready.
compose run --rm -T storage-init >/dev/null ||
  fail "object storage did not become ready for the backup upload (check: docker compose --env-file $ENV_FILE logs storage)"

sh ops/postgres/backup.sh
BACKUP_FILE="$(ls -t backups/novis-*.dump 2>/dev/null | head -n 1 || true)"
log "backup file: ${BACKUP_FILE:-unknown}"

# --- 2. up --------------------------------------------------------------------

log "2/6 docker compose up --build -d"
compose up --build -d

# --- 3. nginx config test + reload ---------------------------------------------
# The ./nginx directory is bind-mounted into the gateway's conf.d
# (docker-compose.yml — directory, not single file: a file bind pins the host
# inode at container creation, so git checkout's rename-replacement above
# would stay invisible to the container forever, #24 round 3). With the
# directory mount the checked-out file IS visible immediately — but a
# still-Running nginx keeps serving its in-memory config: compose only
# recreates it when the spec/image changes, never for a file change alone.
# That is how #24's security headers deployed "successfully" yet never went
# live (round 2), and reload alone could not fix it while the mount was
# single-file (round 3).
# Test the on-disk config inside the container first, reload only if valid,
# and fail the deploy loudly otherwise — never continue with a stale gateway
# config. A graceful reload spawns new workers on the new config while old
# workers drain, and is harmless when `up` just recreated nginx fresh (it
# already read the new file). nginx is the only service bind-mounting host
# config in the root compose (the rest are named data volumes / baked images),
# so this step is nginx-only. The prior config keeps serving until a reload
# succeeds; the -t gate means a broken config fails the deploy BEFORE any
# reload attempt.
log "3/6 nginx config test + reload"
compose exec -T nginx nginx -t ||
  fail "nginx -t failed for the checked-out nginx/default.conf — deploy aborted before reload (previous gateway config still serving)"
compose exec -T nginx nginx -s reload ||
  fail "nginx reload failed — gateway may still serve the previous config; investigate before proceeding"

# --- 4. migrate ---------------------------------------------------------------

log "4/6 prisma migrate deploy"
compose exec -T api npx prisma migrate deploy

# --- 5. seed (idempotent) -----------------------------------------------------

log "5/6 seed question bank"
compose exec -T api npm run prisma:seed:questions

# --- 6. health through the public domain --------------------------------------

wait_http() {
  url="$1"
  label="$2"
  i=0
  code="000"
  while [ "$i" -lt "$HEALTH_ATTEMPTS" ]; do
    code="$(curl -sS -o /dev/null -w '%{http_code}' "$url" 2>/dev/null || echo 000)"
    if [ "$code" = "200" ]; then
      log "$label ok ($url, attempt $((i + 1)))"
      return 0
    fi
    i=$((i + 1))
    sleep "$HEALTH_INTERVAL"
  done
  echo "last status for $url: $code" >&2
  fail "$label not healthy at $url after $((HEALTH_ATTEMPTS * HEALTH_INTERVAL))s"
}

log "6/6 health via $HEALTH_URL"
wait_http "$HEALTH_URL/health" "health"
wait_http "$HEALTH_URL/ready" "ready"

log "staging deployed"
echo "commit=$DEPLOY_SHA"
echo "backup=${BACKUP_FILE:-unknown}"
# Rollback must rebuild: api/web only declare `build:` (no pinned `image:`),
# so `up -d --no-build` would keep reusing the image just built from the new
# commit instead of rolling the code back (#243).
echo "rollback: git -C $STAGING_DIR checkout $PREV_SHA && \\"
echo "          docker compose --env-file $STAGING_DIR/$ENV_FILE up -d --build && \\"
echo "          docker compose --env-file $STAGING_DIR/$ENV_FILE exec -T nginx nginx -t && \\"
echo "          docker compose --env-file $STAGING_DIR/$ENV_FILE exec -T nginx nginx -s reload"
echo "db restore (staging only): CONFIRM_RESTORE=yes sh $STAGING_DIR/ops/postgres/restore.sh <dump>"