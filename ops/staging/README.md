# Staging server (item 9+, issues #13–#22)

One checkout per environment (example: `/srv/novis-staging`, `/srv/novis` for
prod), each running the root `docker-compose.yml`. `nginx` is the only
published port; host-level TLS terminates in front of it (item 9 / #13 —
do NOT add `:443` to the compose file). The assistant usually has NO server
access: default to preparing locally + printing the handoff. On the server,
`novis-env` detection decides.

## First bring-up (on the server, human runs)

```bash
git clone <repo> /srv/novis-staging && cd /srv/novis-staging
git checkout main && git pull
cp .env.staging.example .env.staging
# fill .env.staging: JWT secrets (≥16 chars, different), ZARINPAL_MERCHANT_ID
# (sandbox merchant), SMTP host/user/pass, SENTRY_DSN. Never commit this file.
# env marker for ops/staging/env-detect.sh (alternative to .server-marker):
#   NOVIS_WHERE=server  (already present in .env.staging.example)
echo staging > .server-marker
docker compose --env-file .env.staging up --build -d
docker compose exec -T api npx prisma migrate deploy
docker compose exec -T api npm run prisma:seed:questions
curl -s https://<staging-domain>/health
curl -s https://<staging-domain>/ready
```

Staging boots with `NODE_ENV=production`, so production validation applies:
`PAYMENT_PROVIDER=zarinpal`, real merchant id, https public URLs, smtp mailer.
`fake` + `sandbox/complete` must 404 here just like prod.

## Every update (staging)

Backup → up → migrate → seed → public-URL health. This order is scripted, never
improvised per deploy: `sh ops/staging/deploy.sh` (full order also lives in the
`novis-staging` skill; `@novis-deploy` executes it after reviewer + ops gates).

```bash
# manual, from the server checkout
STAGING_HEALTH_URL=https://<staging-domain> DEPLOY_REF=$(git rev-parse HEAD) \
  sh ops/staging/deploy.sh

# CI deploy wiring on GitHub Actions is still to be restored; until then,
# deploys run from the server checkout via the script above (it takes
# DEPLOY_REF + STAGING_DIR / STAGING_HEALTH_URL the same way).
```

The script refuses to run when `ops/staging/env-detect.sh` does not report
`NOVIS_WHERE=server` + `NOVIS_ENV=staging` (so a local or unknown checkout can
never compose up), on a dirty tree, on a checkout without `.env.staging`, on a ref
that is not on `main`, or without a public health URL. It prints the backup file,
deployed SHA and the rollback/`restore.sh` commands. Raw pieces, for debugging only:

```bash
sh ops/postgres/backup.sh   # also: cron `0 2 * * * cd /srv/novis-staging && sh ops/postgres/backup.sh`
```

## Still-unknown server facts (fill in on first server visit)

This repo was prepared without server access. On the first visit, run (read-only,
redact secrets with `sed 's/=.*/=<redacted>/'`) and record answers here:

- `docker ps --format '{{.Names}} {{.Image}} {{.Status}}'` — which stacks run?
- `docker compose ls` — project names (staging vs prod separation)?
- `ls /srv /opt` — checkout paths? `cat /etc/nginx/sites-enabled/* | head` on the host — TLS + domain routing?
- staging domain + prod domain (update `.env.staging.example` placeholders + this file).

## Rules

- Staging deploys `main` only, clean tree, CI green. Prod deploys need explicit
  human sign-off per deploy (`CONFIRM_PROD=yes`) — never automatic.
- DB restore: staging only, from that env's own `backups/`, `CONFIRM_RESTORE=yes`.
- Never `cat` env files, never paste secrets/tokens into logs or issue comments.
