# Postgres backup & restore (item 10 / issue #14)

## Overview

Automated daily backups with off-server storage (object storage), validated dumps, and
repeatable restore verification on a throwaway database.

## Components

| File | Purpose |
|------|---------|
| `backup.sh` | Create dump → validate → local retention → upload to object storage |
| `restore.sh` | Restore to production DB (`CONFIRM_RESTORE=yes`) or verify on throwaway DB (`--verify`) |
| `verify-backup.sh` | Pick newest `*.dump` in `BACKUP_DIR`, verify via `restore.sh --verify`; no dump = failure (issue #30) |
| `alert-failure.sh` | Journal record (+ optional `ALERT_WEBHOOK` POST) for a failed unit; argument is the failed unit name (issue #30) |
| `ops/systemd/novis-backup.service` | systemd service (runs `backup.sh`) |
| `ops/systemd/novis-backup.timer` | systemd timer (daily 02:00 server local time, persistent) |
| `ops/systemd/novis-backup-verify.service` | systemd service (runs `verify-backup.sh`) |
| `ops/systemd/novis-backup-verify.timer` | systemd timer (weekly, Sundays 03:00 server local time, persistent) |
| `ops/systemd/novis-backup-alert@.service` | Template alert unit triggered by `OnFailure=` (journal + optional webhook) |

## Daily automation (systemd timer)

**On the server (one-time setup):**

```bash
# Timers fire in server local time — set it to Asia/Tehran first
sudo timedatectl set-timezone Asia/Tehran
timedatectl | grep "Time zone"

# Copy unit files (backup, weekly verify, and the OnFailure alert template)
sudo cp ops/systemd/novis-backup.service /etc/systemd/system/
sudo cp ops/systemd/novis-backup.timer /etc/systemd/system/
sudo cp ops/systemd/novis-backup-verify.service /etc/systemd/system/
sudo cp ops/systemd/novis-backup-verify.timer /etc/systemd/system/
sudo cp 'ops/systemd/novis-backup-alert@.service' /etc/systemd/system/

# Enable and start
sudo systemctl daemon-reload
sudo systemctl enable --now novis-backup.timer
sudo systemctl enable --now novis-backup-verify.timer

# Check status
systemctl list-timers novis-backup.timer novis-backup-verify.timer
journalctl -u novis-backup.service -f
systemd-analyze verify /etc/systemd/system/novis-backup.service \
  /etc/systemd/system/novis-backup-verify.service \
  '/etc/systemd/system/novis-backup-alert@.service' \
  /etc/systemd/system/novis-backup.timer \
  /etc/systemd/system/novis-backup-verify.timer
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

**Alerting on failure (issue #30):** both `novis-backup.service` and
`novis-backup-verify.service` declare
`OnFailure=novis-backup-alert@%p.service` (`%p` = failed unit prefix, no
`.service` suffix; the full-unit-name specifier would produce a
double-suffix instance). When either unit fails, systemd starts e.g.
`novis-backup-alert@novis-backup.service`, which runs `alert-failure.sh`
(`%i` = failed unit prefix, e.g. `novis-backup`):

- **Always** writes an `ALERT: systemd unit failed: ...` record to the journal
  (`journalctl -u novis-backup-alert@novis-backup.service`), even when no
  webhook is configured — a missing webhook never suppresses the journal alert.
- If `ALERT_WEBHOOK` is set in `.env.staging`, also POSTs
  `{"text":"Novis systemd unit failed: <unit>"}` (best-effort: a failing or
  missing `curl` is logged, the alert unit still exits 0).

This systemd path backs up the script-level alerts inside `backup.sh`
(`ALERT_EMAIL` via sendmail / `ALERT_WEBHOOK` via curl on failure), which are
best-effort (`|| true`) and can fail silently. After updating the backup
service unit, run `sudo systemctl daemon-reload` and install the alert
template unit as shown in the setup above, otherwise `OnFailure` has no
loaded template to trigger.

## Weekly restore verification (automated, issue #30)

`novis-backup-verify.timer` runs `novis-backup-verify.service` **weekly on
Sundays at 03:00** server local time (`RandomizedDelaySec=15m`,
`Persistent=true` — a missed Sunday run executes on next boot). The service
runs `verify-backup.sh`, which selects the newest `*.dump` in `BACKUP_DIR`
(`/var/backups/novis` via the unit's `Environment=`) and runs
`sh ops/postgres/restore.sh --verify <dump>` against it (throwaway database,
dropped afterwards — see "Automated verification" below).

- Verify success → exit 0, nothing else happens.
- Verify failure **or no dump found at all** → non-zero exit, which triggers
  the same `OnFailure` alert path as a backup failure (journal record in
  `novis-backup-alert@novis-backup-verify.service`, plus webhook POST when
  `ALERT_WEBHOOK` is set). "No backup exists" is treated as a broken state,
  not a skip.
- Manual run / check without the timer:

  ```bash
  sudo systemctl start novis-backup-verify.service
  systemctl status novis-backup-verify.service   # exit 0 expected on a healthy dump
  journalctl -u novis-backup-verify.service -n 50 --no-pager
  # Force the alert path in a test environment:
  sudo systemctl start novis-backup-alert@novis-backup.service
  journalctl -u novis-backup-alert@novis-backup.service -n 20 --no-pager
  ```

  `RESTORE_SH` may override the restore script path in `verify-backup.sh`
  (test seam for the selection logic; the systemd unit does not set it).

## Before every migration

`ops/staging/deploy.sh` runs `backup.sh` automatically before `prisma migrate deploy`.
The same env vars apply; `BACKUP_DIR` defaults to `./backups` in the checkout.

## Local retention

`RETENTION_DAYS` (default `7`) prunes `novis-*.dump` files older than N days
from `BACKUP_DIR`. It must be a non-negative integer — any other value fails
the backup loudly (with `ALERT_EMAIL`/`ALERT_WEBHOOK` notification) instead of
silently changing pruning semantics. object storage lifecycle is managed separately (bucket versioning or
ILM policy recommended).

## Backup file permissions (issue #130)

Dumps contain PII (users, students, parents, messages), so they are owner-only:

- `backup.sh` sets `umask 077`: new dumps are `0600` and `BACKUP_DIR` is `0700`,
  even when the script is started from a shell with a wider umask (e.g. `022`).
- An existing `BACKUP_DIR` is `chmod 700`ed on the next run (`mkdir -m` only
  applies to newly created directories), and the dump file is explicitly
  `chmod 600`ed in case a file with the same name already exists.
- The systemd units set `UMask=0077` as a second layer.
- Restore/verify must run as the dump owner or root (the systemd units run as
  root); another local user can no longer read a dump.
- Dumps created before this change may still be `0644`. The `0700` directory
  already blocks other local users, but the owner should clean them up once:
  `sudo chmod 600 /var/backups/novis/*.dump` (or delete old dumps).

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

Run this weekly via `novis-backup-verify.timer` (see "Weekly restore
verification" above) to prove backups are restorable, or manually/CI on demand.

## Backup file naming

`novis-YYYYMMDD-HHMMSS.dump` (e.g., `novis-20260115-020000.dump`)

- Local: `BACKUP_DIR/novis-<stamp>.dump` (default `./backups/`, systemd uses `/var/backups/novis/`)
- object storage: `MINIO_BACKUP_BUCKET/novis-<stamp>.dump`

## Adding a new environment (production)

1. Create `/srv/novis` checkout, `.env` with production values, `echo production > .server-marker`
2. Copy systemd units (backup + verify + `novis-backup-alert@` template) to `/etc/systemd/system/` (or use a separate instance name)
3. Set `MINIO_BACKUP_BUCKET=novis-backups-prod` (separate bucket)
4. Enable timers: `sudo systemctl enable --now novis-backup.timer novis-backup-verify.timer`
5. **Production restore requires a fresh backup first** — never restore blindly.

## Security notes

- No secrets in git: `.env.staging` / `.env` are gitignored
- Backup files never committed (gitignore `backups/` and `/var/backups/novis/`)
- object storage bucket is private; no public download links
- `restore.sh` refuses production target without explicit confirmation
- PII in dumps: treat backup files as sensitive data (encryption at rest in object storage recommended)
- Local dump files and `BACKUP_DIR` are owner-only (`0600`/`0700`) - see "Backup file permissions"

## Troubleshooting

| Symptom | Check |
|---------|-------|
| `pg_dump` fails | `docker compose logs postgres`, check DB connectivity |
| upload fails | verify storage credentials and endpoint, and that the `novis_default` network exists |
| Timer not firing | `systemctl status novis-backup.timer`, `journalctl -u novis-backup.service` |
| Verify timer not firing | `systemctl list-timers novis-backup-verify.timer`, `systemctl status novis-backup-verify.timer` |
| No alert in journal after a failure | Alert template unit installed at `/etc/systemd/system/novis-backup-alert@.service` and `daemon-reload` run after updating the service unit (`journalctl -u novis-backup-alert@novis-backup.service`) |
| Verify: no dump found | `ls -lt /var/backups/novis/*.dump` — backups are not landing in `BACKUP_DIR`; check `journalctl -u novis-backup.service` |
| Verify fails | Run manually with `--verify`, check table counts in throwaway DB |
| Restore fails | Ensure no active connections to target DB; `pg_restore --clean` needs exclusive access |