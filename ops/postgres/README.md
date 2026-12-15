# Postgres backup & restore (item 10 / issue #14)

## Overview

Automated daily backups with off-server storage (object storage), validated dumps, and
repeatable restore verification on a throwaway database.

## Components

| File | Purpose |
|------|---------|
| `backup.sh` | Create dump → validate → local retention → upload to object storage |
| `restore.sh` | Restore to production DB (`CONFIRM_RESTORE=yes`) or verify on throwaway DB (`--verify`) |
| `ops/systemd/novis-backup.service` | systemd service (runs `backup.sh`) |
| `ops/systemd/novis-backup.timer` | systemd timer (daily 02:00 server local time, persistent) |

## Daily automation (systemd timer)

**On the server (one-time setup):**

```bash
# Timers fire in server local time — set it to Asia/Tehran first
sudo timedatectl set-timezone Asia/Tehran
timedatectl | grep "Time zone"

# Copy unit files
sudo cp ops/systemd/novis-backup.service /etc/systemd/system/
sudo cp ops/systemd/novis-backup.timer /etc/systemd/system/

# Enable and start
sudo systemctl daemon-reload
sudo systemctl enable --now novis-backup.timer

# Check status
systemctl list-timers novis-backup.timer
journalctl -u novis-backup.service -f
```

The timer runs daily at 02:00 server local time (server timezone must be
Asia/Tehran — see setup above; `OnCalendar=` has no per-timer timezone key).
`Persistent=true` ensures
a missed run (e.g., server down at 02:00) executes on next boot.

**Environment for the service** (sourced from `/srv/novis-staging/.env.staging`):

- `POSTGRES_USER`, `POSTGRES_DB`, `POSTGRES_PASSWORD` — DB credentials
- `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD`, `MINIO_ENDPOINT` — object storage credentials
- `MINIO_BACKUP_BUCKET` — off-server bucket (default: `novis-backups`)
- `RETENTION_DAYS` — local retention (default: `7`)
- `BACKUP_DIR` — overridden by service to `/var/backups/novis` (persistent, outside git)
- `ALERT_EMAIL` — optional, failure alert via sendmail
- `ALERT_WEBHOOK` — optional, failure alert via HTTP POST (JSON `{"text":"..."}`)

**Alerting on failure:** systemd captures stdout/stderr to journald. For active
alerts, uncomment `OnFailure=novis-backup-alert@%n.service` in the service file
and create a corresponding alert unit, or set `ALERT_EMAIL`/`ALERT_WEBHOOK` in
`.env.staging` (the script sends on non-zero exit).

## Before every migration

`ops/staging/deploy.sh` runs `backup.sh` automatically before `prisma migrate deploy`.
The same env vars apply; `BACKUP_DIR` defaults to `./backups` in the checkout.

## Local retention

`RETENTION_DAYS` (default `7`) prunes `novis-*.dump` files older than N days
from `BACKUP_DIR`. It must be a non-negative integer — any other value fails
the backup loudly (with `ALERT_EMAIL`/`ALERT_WEBHOOK` notification) instead of
silently changing pruning semantics. object storage lifecycle is managed separately (bucket versioning or
ILM policy recommended).

## Off-server backup (object storage)

- Bucket: `MINIO_BACKUP_BUCKET` (default `novis-backups`)
- **Private by default**: buckets are created private; a best-effort private ACL is re-asserted on every upload
- No public access; only object storage credentials can read
- Upload uses aws-cli `s3 cp` from a digest-pinned container on the compose network

## Restore

### Production restore (staging only)

```bash
CONFIRM_RESTORE=yes sh ops/postgres/restore.sh ./backups/novis-20260115-020000.dump
# Then verify: POST /api/v1/auth/login
```

- Requires `CONFIRM_RESTORE=yes` (safety lock)
- Runs `pg_restore --clean --if-exists` into the live compose database
- **Never** run against production without a fresh backup first

### Automated verification (throwaway DB)

```bash
sh ops/postgres/restore.sh --verify ./backups/novis-20260115-020000.dump
```

- No `CONFIRM_RESTORE` needed (read-only verification)
- Creates temporary database `novis_verify_<timestamp>`
- Restores dump into it
- Checks core tables exist and are readable: `users`, `students`, `subscriptions`, `parents`
- Verifies referential integrity (`students.user_id → users.id`, `subscriptions.user_id → users.id`)
- Drops temporary database on completion (success or failure — a failed verify never leaks a DB)
- Exits 0 on success, non-zero on any check failure (CI-friendly); an *empty* table is only a WARN so fresh/seedless databases still verify green

Use this in CI or as a periodic cron to prove backups are restorable.

## Backup file naming

`novis-YYYYMMDD-HHMMSS.dump` (e.g., `novis-20260115-020000.dump`)

- Local: `BACKUP_DIR/novis-<stamp>.dump` (default `./backups/`, systemd uses `/var/backups/novis/`)
- object storage: `MINIO_BACKUP_BUCKET/novis-<stamp>.dump`

## Adding a new environment (production)

1. Create `/srv/novis` checkout, `.env` with production values, `echo production > .server-marker`
2. Copy systemd units to `/etc/systemd/system/` (or use a separate instance name)
3. Set `MINIO_BACKUP_BUCKET=novis-backups-prod` (separate bucket)
4. Enable timer: `sudo systemctl enable --now novis-backup.timer`
5. **Production restore requires a fresh backup first** — never restore blindly.

## Security notes

- No secrets in git: `.env.staging` / `.env` are gitignored
- Backup files never committed (gitignore `backups/` and `/var/backups/novis/`)
- object storage bucket is private; no public download links
- `restore.sh` refuses production target without explicit confirmation
- PII in dumps: treat backup files as sensitive data (encryption at rest in object storage recommended)

## Troubleshooting

| Symptom | Check |
|---------|-------|
| `pg_dump` fails | `docker compose logs postgres`, check DB connectivity |
| upload fails | verify storage credentials and endpoint, and that the `novis_default` network exists |
| Timer not firing | `systemctl status novis-backup.timer`, `journalctl -u novis-backup.service` |
| Verify fails | Run manually with `--verify`, check table counts in throwaway DB |
| Restore fails | Ensure no active connections to target DB; `pg_restore --clean` needs exclusive access |