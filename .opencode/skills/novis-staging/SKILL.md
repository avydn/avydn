---
name: novis-staging
description: Bring up and update the Novis staging stack on the server (docker compose + nginx + domain) with backup-first deploys and public-URL health gates.
---

# novis-staging — staging bring-up and deploy

Server layout: one checkout per environment (e.g. `/srv/novis-staging` and `/srv/novis`), each running the root `docker-compose.yml` where `nginx` is the only published port and host-level TLS terminates in front of it (item 9, #13). If the real server differs, update `ops/staging/README.md` first — never improvise per-deploy.

Staging boots with `NODE_ENV=production`, so all production hard-fails apply to it too: no `fake` gateway, real `ZARINPAL_MERCHANT_ID`, https public URLs, JWT secrets ≥16 chars and different.

## Preconditions (stop if any fail)

1. `novis-env` says `NOVIS_WHERE=server`. On local, only prepare + print the handoff.
2. Confirm `NOVIS_ENV=staging`. Anything targeting production needs human `CONFIRM_PROD=yes`.
3. `git status` clean, on `main`, freshly pulled. Staging deploys `main` only.
4. CI green for the deployed commit (jobs `backend`, `frontend`, `integration`, `docker`).
5. `.env.staging` exists (never committed — only `.env.staging.example` lives in git) and carries the env marker `NOVIS_WHERE=server`. Check key presence with redacted values only.

## Deploy (staging)

1. Backup first: `sh ops/postgres/backup.sh` (also mandatory once before every migrate).
2. `docker compose --env-file .env.staging up --build -d`
3. Nginx config test + reload (`./nginx` is directory-bind-mounted into `conf.d` — never
   single-file, which pins the inode against git's rename-replacement, #24 round 3; a
   still-Running gateway still needs a reload to pick up file changes): `docker compose
   exec -T nginx nginx -t`, then only if valid `docker compose exec -T nginx nginx -s reload`; failure aborts the deploy.
4. Migrate: `docker compose exec -T api npx prisma migrate deploy`
5. Seed catalog (idempotent): `docker compose exec -T api npm run prisma:seed:questions`
6. Health through the PUBLIC domain, never container ports: `GET https://<staging-domain>/health`, `/ready`, one login `POST /api/v1/auth/login`, and the `/billing/result` page for the relevant outcome.
7. Staging asserts: `PAYMENT_PROVIDER=zarinpal` (sandbox merchant), `MAIL_DRIVER=smtp`, Swagger not publicly reachable, `POST /billing/sandbox/complete` returns 404.

Steps 1–6 are scripted: prefer `sh ops/staging/deploy.sh` (same order, refuses a dirty
tree / missing `.env.staging` / missing health URL, prints backup + SHA + rollback).
CI deploy wiring on GitHub Actions is still to be restored (`ops/ci/README.md`) —
until then, deploys run from the server checkout via that script.
Steps 6–7 assertions stay manual — CI only gates `/health` and `/ready`.

## Rollback

- Code: `git checkout <prev-sha>` then `up -d --no-build`. DB restore only from that environment's own `backups/` dir: `CONFIRM_RESTORE=yes sh ops/postgres/restore.sh ...` (staging only; never prod without a fresh backup first).
