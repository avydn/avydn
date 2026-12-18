---
name: novis-env
description: Detect whether the checkout runs on a local machine or on the staging/production server, and gate server-only actions.
---

# novis-env — local vs server detection

Load this skill FIRST whenever a task may touch staging, production, docker deploy, migrations, or real user data. The assistant is usually on a local machine with no server access; sometimes it runs on the server. Never assume — always detect.

## Detect (read-only, never print secrets)

1. From the repo root run `sh ops/staging/env-detect.sh`. It prints `NOVIS_WHERE=local|server` and `NOVIS_ENV=...`.
2. Trust order: `NOVIS_ENV` env var → gitignored `.server-marker` file at repo root (contains `staging` or `production`) → `NOVIS_ENV`/`NOVIS_WHERE` inside the gitignored `.env` or `.env.staging` → running `novis-*` containers as a hint only (and only when nothing above was set). `NOVIS_ENV` names the environment (`local|staging|production`); `NOVIS_WHERE` is just a `server|local` hint: in `.env.staging` it implies `staging`, in `.env` it needs `NOVIS_ENV` (never guessed).
3. Never `cat` an env file. If you must inspect one, redact values: `sed 's/=.*/=<redacted>/' .env.staging | head -30`.
4. Server setup (run once per server checkout, by a human): `echo staging > .server-marker` (or `production`), or set `NOVIS_WHERE=server` (+ `NOVIS_ENV=staging`) in `.env.staging`, or export `NOVIS_ENV=staging` in the shell profile. Local setup: `NOVIS_WHERE=local` in `.env`.

## Gate

- `NOVIS_WHERE=local` (the default — including right now, no server access): do NOT run `docker compose up`, remote `prisma migrate deploy`, or any SSH/deploy step. Prepare everything locally and print the exact server handoff commands instead.
- `NOVIS_WHERE=server`: announce `NOVIS_ENV` (staging vs production) before doing anything mutating. Production needs explicit human `CONFIRM_PROD=yes` for every mutating step; staging proceeds after a fresh backup.
- Ambiguous (containers running but no marker/var): stop and ask the human which environment this is. Never guess production.
