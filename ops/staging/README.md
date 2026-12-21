# Staging server (item 9+, issues #13–#22)

One checkout per environment (example: `/srv/novis-staging`, `/srv/novis` for
prod), each running the root `docker-compose.yml`. `nginx` is the only
published port; host-level TLS terminates in front of it (item 9 / #13 —
do NOT add `:443` to the compose file). The assistant usually has NO server
access: default to preparing locally + printing the handoff. On the server,
`novis-env` detection decides.

Actual staging (filled in 2026-12-16): checkout `/root/srv/novis` (root-owned,
development checkout stays at `/home/novis/novis`), domain `novis.avyd.ir`.
That host already runs nginx for other sites on 80/443, so host TLS terminates
in front of compose nginx as usual, but compose nginx binds **loopback only**
(`HTTP_PORT=127.0.0.1:8080` in `.env.staging` — the compose mapping
`${HTTP_PORT}:80` then becomes `127.0.0.1:8080:80`) and the host nginx site
`/etc/nginx/sites-available/novis.avyd.ir` proxies `443 -> 127.0.0.1:8080`
with a webroot ACME location kept on port 80 for `certbot renew`. Do not
"fix" this back to `HTTP_PORT=80`: the host nginx owns 80/443.

## First bring-up (on the server, human runs)

```bash
git clone <repo> /srv/novis-staging && cd /srv/novis-staging
git checkout main && git pull
cp .env.staging.example .env.staging
# fill .env.staging: JWT secrets (≥32 random chars, different, e.g.
# `openssl rand -hex 32`; placeholders boot-fail, #17), ZARINPAL_MERCHANT_ID
# (sandbox merchant), SMTP host/user/pass, SENTRY_DSN. Never commit this file.
# env marker for ops/staging/env-detect.sh (alternative to .server-marker):
#   NOVIS_WHERE=server  (already present in .env.staging.example; in
#   .env.staging it implies staging, and NOVIS_ENV=staging names it explicitly)
echo staging > .server-marker
docker compose --env-file .env.staging up --build -d   # also runs the one-shot `migrate` service (below) before `api` starts
docker compose exec -T api npm run prisma:seed:questions
curl -s https://<staging-domain>/health
curl -s https://<staging-domain>/ready
```

Migrations (#26): there is exactly one bring-up path now — the `up` above
runs the explicit one-shot `migrate` service (`prisma migrate deploy`,
`restart: "no"`) and `api` waits for it (`service_completed_successfully`),
so no separate manual `exec … migrate deploy` belongs in this sequence.
Neither API entrypoint migrates anymore (`docker-entrypoint.sh` only starts
the app): `docker compose restart api`, and container restarts after a host
reboot (`restart: unless-stopped`), **never** change the schema — the only
ways migrations apply are `up` (via the `migrate` service), an explicit
`docker compose --env-file .env.staging run --rm migrate`, or `deploy.sh`
below. On an existing database, back up first (`sh ops/postgres/backup.sh`)
before any manual/`up`-triggered migrate; first bring-up has an empty DB.

Staging boots with `NODE_ENV=production`, so production validation applies:
`PAYMENT_PROVIDER=zarinpal`, real merchant id, https public URLs, smtp mailer,
and JWT secrets that are ≥32 random chars and not known placeholders
(`change-me-*`, `fill-me-*`, CI defaults — boot fails otherwise, #17).
`fake` + `sandbox/complete` must 404 here just like prod.

## Every update (staging)

Backup → up → nginx config test + reload → migrate → seed → public-URL health.
This order is scripted, never improvised per deploy: `sh ops/staging/deploy.sh`
(full order also lives in the `novis-staging` skill; `@novis-deploy` executes
it after reviewer + ops gates). Since #26 the entrypoint no longer migrates,
so the `up` step runs the one-shot `migrate` service before `api` (still
after the step-1 backup), and the script's migrate step re-runs
`migrate deploy` idempotently inside the running `api`; a plain
`docker compose restart api` never migrates.

```bash
# manual, from the server checkout
STAGING_HEALTH_URL=https://<staging-domain> DEPLOY_REF=$(git rev-parse HEAD) \
  sh ops/staging/deploy.sh

# GitHub Actions wiring (2026-12-16): the `Deploy Staging` workflow
# (.github/workflows/deploy-staging.yml) runs after the CI workflow succeeds
# on `main` (workflow_run) and SSHes into this checkout to run the same
# script (secrets STAGING_SSH_KEY/HOST/USER/PORT; this server's SSH port is
# 9011). It passes the exact CI-approved SHA as DEPLOY_REF
# (`workflow_run.head_sha`, or `github.sha` for `workflow_dispatch`), so a
# commit pushed after CI went green is never picked up by the script's
# `git fetch` (#19); deploy.sh logs when the deployed SHA lags origin/main.
# Manual `workflow_dispatch` is the human override; deploys straight
# from the server checkout via the script above still work.
```

Nginx config reload (#24 rounds 2–3): the `./nginx` **directory** is
bind-mounted into the gateway's `conf.d` (`./nginx:/etc/nginx/conf.d:ro` in
both composes — never a single-file bind: that pins the host inode at
container creation, and `git checkout` replaces files by rename, so the
running gateway would keep seeing the old inode's content forever, reload or
not — round 3). Even with the directory mount, a checkout only updates the
file on disk while a still-Running `novis-nginx-1` keeps serving its
in-memory config — compose does not recreate it when only the file changed
(round 2). Step 3 of
`deploy.sh` therefore runs `nginx -t` inside the container and reloads only
if valid (`docker compose exec -T nginx nginx -t`, then `nginx -s reload`),
failing the deploy loudly otherwise; the previous config keeps serving until
a reload succeeds, and the step is harmless when `up` recreated nginx fresh.
Nginx is the only service bind-mounting host config in the root compose (the
rest are named data volumes or baked images), so no other service needs this.
Bootstrap caveat (same shape as #19): the workflow SSHes in and runs
`sh ops/staging/deploy.sh` from the **server** checkout, so the deploy that
checks out a changed `deploy.sh` still executes the old copy; the new reload
step first runs on the *next* deploy trigger (any later merge, or a manual
`workflow_dispatch` of the new main SHA). (Round 3's compose volume change is
self-applying by comparison: the spec change alone forces gateway recreation
on the auto-deploy's `up`, binding the directory with the checked-out files —
headers can go live on that deploy; the dispatch rerun then proves the
reload path.)

The script refuses to run when `ops/staging/env-detect.sh` does not report
`NOVIS_WHERE=server` + `NOVIS_ENV=staging` (so a local or unknown checkout can
never compose up), on a dirty tree, on a checkout without `.env.staging`, on a ref
that is not on `main`, or without a public health URL. `env-detect.sh` has its
regression tests in `ops/staging/env-detect.test.sh` (`sh` it after changing the
detection rules) - 21 throwaway-fixture cases, no real env files or secrets. It
prints the backup file, deployed SHA and the rollback/`restore.sh` commands.
The rollback hint checks out the previous SHA and runs `up -d --build`
(api/web only declare `build:`, no pinned `image:`, so `--no-build` would keep
the image built from the new commit, #243), then `nginx -t` + reload. Raw
pieces, for debugging only:

```bash
sh ops/postgres/backup.sh   # also: cron `0 2 * * * cd /srv/novis-staging && sh ops/postgres/backup.sh`
```

## Known server facts (first visit 2026-12-16)

- Staging checkout: `/root/srv/novis` (root-owned); dev checkout on the same
  host: `/home/novis/novis`. Compose project name is `novis` (from the
  compose `name:`), so containers/network are `novis-*` / `novis_default`.
- Staging domain `novis.avyd.ir` (DNS A -> this host). Host nginx 1.26 owns
  80/443 for other sites (`asn.avyd.ir`, `ass.avyd.ir`); the Novis host site
  terminates TLS for `novis.avyd.ir` (Let's Encrypt via certbot webroot,
  `certbot.timer` active) and proxies to compose nginx on `127.0.0.1:8080`.
- X-Forwarded-For contract (#14): the host site MUST append the real client
  address to `X-Forwarded-For` (`proxy_set_header X-Forwarded-For
  $proxy_add_x_forwarded_for;`, the nginx default behaviour) and must NOT
  strip or rewrite it differently. Compose nginx trusts only loopback +
  `172.16.0.0/12` (`set_real_ip_from`, `real_ip_recursive on` in
  `nginx/default.conf`) and forwards a single normalized `$remote_addr` to
  the API, which the throttler keys its rate-limit buckets on. A host site
  that drops the header breaks per-client rate limiting (every client
  shares the proxy's bucket); one that trusts the client-supplied chain
  re-opens the spoofing hole from #14. The recursive walk stops at the
  host-appended client address, so it must be the real address the host
  socket sees (true for internet clients at the TLS terminator).
- SSH port is 9011 (not 22); GitHub Actions deploy uses secrets
  `STAGING_SSH_KEY` (ed25519, public half in root `authorized_keys`),
  `STAGING_HOST`, `STAGING_USER`, `STAGING_SSH_PORT`.
- Backups: `novis-backup.timer` installed from `ops/systemd/` with the
  checkout path substituted (`/srv/novis-staging` -> `/root/srv/novis` via
  sed on the server copy). Issue #30 also adds `novis-backup-verify.timer`
  (weekly Sunday 03:00 restore verification) and the
  `novis-backup-alert@.service` `OnFailure` template — install all units
  together and `daemon-reload` (see `ops/postgres/README.md`).
  `.env.staging` must NOT set `BACKUP_DIR`, or the
  systemd `Environment=BACKUP_DIR=/var/backups/novis` loses to the env file;
  deploys use the `./backups` default. Server timezone is Asia/Kolkata, so
  the 02:00 timer fires at 02:00 IST.
- Mail: `mail.avyd.ir:587` STARTTLS (`MAIL_SECURE=false`) authenticated OK
  with the `novis@avyd.ir` mailbox; AI via `https://api.gapgpt.ir/v1`
  (`/models`, chat and `text-embedding-3-small` embeddings verified).
- Still TODO on the human side: replace the placeholder
  `ZARINPAL_MERCHANT_ID` in `.env.staging` with a real Zarinpal *sandbox*
  merchant id for real sandbox payments (`ZARINPAL_SANDBOX=true`).

## Rules

- Staging deploys `main` only, clean tree, CI green. Prod deploys need explicit
  human sign-off per deploy (`CONFIRM_PROD=yes`) — never automatic.
- DB restore: staging only, from that env's own `backups/`, `CONFIRM_RESTORE=yes`.
- Never `cat` env files, never paste secrets/tokens into logs or issue comments.
