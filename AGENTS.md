# AGENTS.md — Novis

NestJS modular monolith (`backend/`) + Next.js app (`frontend/`) behind `nginx/` as the only public port. No root workspace; each package has its own `package-lock.json`.

GitHub issues are the work-order source of truth. Tracker home is THIS repo (`avydn/avydn`) since 2026-12-15; predecessor `mohammad-fazeli/novis` is retired — its launch-gate epic #4 and items #13–#22/#28 are all CLOSED there (verified). Two closures do not match the code (Swagger prod lockdown, frontend unit tests) plus k6/refund/OCR-async gaps were re-filed here as #3–#7; MinIO upstream removal is #1. Always qualify old numbers with the predecessor repo. **Only technical / implementation work is tracked there.** On 2026-10-06 the owner deleted every manual-verification / human-test issue (#5–#12, #21 — the `ops-verify` label): do not recreate them, and do not wait on them as acceptance criteria. Open items run in number order; do not start the next early unless the issue marks it parallel-safe ("قابل موازی"), do not rebuild "done" sections, and do not build the explicitly out-of-scope list (teacher plans, `schools`/`classrooms`, SMS/push, microservices, etc.). Former `TASK.md` was removed 2026-10-01; its content lives in the issues. Issue numbers are the only valid handle now — the old `item N = issue N+4` mapping is dead, so refer to issues directly.

## Layout

- `backend/src/main.ts` (Fastify, `trustProxy:true`) → `app.module.ts`: `identity profile media billing ai-tutor analytics workspace exam knowledge messaging health mail` (+ `PrismaModule`).
- `backend/prisma/schema.prisma`; generated client at `backend/src/generated/prisma-client` (`moduleFormat: cjs`, gitignored + eslint-ignored). Never edit generated output.
- `frontend/src/lib/{api,auth,curriculum,dashboard,chat,billing,exams,tasks}` + `stores/` (Zustand) + `app/`. Curriculum is duplicated: `frontend/src/lib/curriculum` and `backend/src/modules/ai-tutor/domain/subjects.ts` — keep in sync.
- `nginx/default.conf`: `/health`, `/ready`, `/docs*`, `/api/` → `api:3001` (do not strip `/api/v1`); `/novis/` → RustFS (S3-compatible) path-style signed URLs; `/` → `web:3000`. SSE needs buffering off / long timeouts. Composes bind-mount the `nginx/` **directory** into `conf.d` (never single-file — inode pinning hides git-checkout replacements from the running gateway, #24) and staging `deploy.sh` test+reloads nginx after `up`.
- Persian PDF font must exist in both places (CI asserts): `backend/src/modules/analytics/assets/NotoNaskhArabic-Regular.ttf` and `dist/...` after build. Same invariant for the bundled OCR tessdata (#22): `backend/src/modules/ai-tutor/infrastructure/ocr/tessdata/{fas,eng}.traineddata` (committed, Apache-2.0 — see its `LICENSE.txt`; never download language data at runtime) and `dist/...` after build; `nest-cli.json` assets copy them and the Docker image ships them via `dist`.

## Run (pick one stack)

Preferred dev (watch, single host port):
```bash
cp .env.dev.example .env.dev
docker compose --env-file .env.dev -f docker-compose.dev.yml up --build
```
Host API + container infra (published ports):
```bash
# from backend/
docker compose -f docker-compose.yml up -d
cp .env.example .env
npm run prisma:generate && npm run prisma:migrate
npm run start:dev   # http://localhost:3001, Swagger /docs, API prefix /api/v1 except /health /ready
```
Host web: `cp frontend/.env.example frontend/.env.local` then `npm run dev`.
Root prod-like: `cp .env.example .env && docker compose up --build`.

Env gotchas (all verified in `env.validation.ts` + `configuration.ts`):
- If `HTTP_PORT` changes, also update `CORS_ORIGIN`, `API_PUBLIC_URL`, `APP_PUBLIC_URL`, `MINIO_PUBLIC_PORT` to the same port.
- `NEXT_PUBLIC_*` is baked at Docker build time (build args). In Docker both API vars are same-origin `/api/v1`; on host, stream URL must bypass Next rewrite: `NEXT_PUBLIC_API_STREAM_URL=http://localhost:3001/api/v1` or SSE tokens buffer.
- Production boot hard-fails on `PAYMENT_PROVIDER=fake`, `MAIL_DRIVER=console`, missing `ZARINPAL_MERCHANT_ID`, non-https public URLs (localhost http exempt), JWT secrets <16 chars or equal (anywhere), and in production also <32 chars or known placeholders (`change-me-*`/`fill-me-*`/CI defaults, #17).
- `MAIL_DRIVER` defaults to `console` (dev) / `smtp` (prod); prod without `MAIL_HOST` throws. `LLM_API_KEY` empty → tutor 503 at runtime. `OCR_PROVIDER` defaults to `fake` in `test`, `tesseract` otherwise.
- Migrations never run on API startup (#26): `backend/docker-entrypoint.sh` and `.dev.sh` only start the app, so `docker compose restart api` (or a host reboot) cannot change the schema. The explicit one-shot `migrate` service in the root+dev composes applies them on `up` (`api` depends on it with `service_completed_successfully`); manual re-run is `docker compose run --rm migrate` — back up first on any existing DB. Staging `deploy.sh` keeps backup → up → nginx reload → exec migrate → seed.

## Environments (local vs server)

- Default assumption: the assistant runs on a LOCAL machine with NO server access. Sometimes it runs on the server — always detect first via skill `novis-env` (`sh ops/staging/env-detect.sh` → `NOVIS_WHERE=local|server`, `NOVIS_ENV=...`). Never guess production; ambiguous = ask the human.
- Detection trust order: real env var → `.server-marker` → `NOVIS_ENV`/`NOVIS_WHERE` in the gitignored `.env` (local machine: `NOVIS_WHERE=local`) or `.env.staging` → running containers as a hint only (and only when nothing above was set). `NOVIS_ENV` names the environment (`local|staging|production`); `NOVIS_WHERE` is only a `server|local` hint: in `.env.staging` `NOVIS_WHERE=server` implies staging, but in `.env` it requires `NOVIS_ENV` (the script never guesses production).
- On local: never run deploys, remote migrates, or SSH steps — prepare + print the server handoff instead.
- Staging (server checkout, `NODE_ENV=production`, env from `.env.staging` created from `.env.staging.example`): deploys `main` only, clean tree, CI green, backup-first (`sh ops/postgres/backup.sh`), health via public domain. Full flow: skill `novis-staging`, executor `@novis-deploy`, guide `ops/staging/README.md`. The same order is scripted in `ops/staging/deploy.sh` — never improvise a different order.
- Production mutates only with explicit human `CONFIRM_PROD=yes` per deploy — never automatic. Never commit `.env.staging` / print secrets (`sed 's/=.*/=<redacted>/'`).

## Verify

Node 22 LTS is the single supported major (#141): Docker base images (`node:22-alpine`, prod + dev), GitHub Actions and GitLab CI, and the `engines` floors (backend `>=22.12.0`, frontend `>=20.9.0`) move together.
Backend (`backend/`, Node >=22.12, CI `NODE_ENV=test`, `TZ=Asia/Tehran`, engine-strict):
```bash
npm run lint:check          # CI uses this; `lint` has --fix, don't use in CI
npm run test:ci             # unit: rootDir src, *.spec.ts
npm run test:e2e -- --runInBand --forceExit  # needs Postgres; CI: pgvector:pg16 + `npx prisma migrate deploy`
npm run build
npx prisma validate && npx prisma migrate status
npm run prisma:seed:questions  # idempotent (skips dupes); rebuilt into API image before staging use
```
Single test: `npx jest src/<path>/<file>.spec.ts` (unit) — e2e suite is one file (`test/app.e2e-spec.ts`).
Frontend (`frontend/`, Node >=20.9): `npm run lint`, `npm run test` (Vitest, `frontend/src/**/*.test.ts`), `npm run build`.
Known flake: `npm run build` can die with `TurbopackInternalError: Failed to write app endpoint /page` (`ModuleGraph::from_graphs was canceled`) from a stale `frontend/.next`. Clear that directory (the assistant's `rm -rf` is denied → ask the human) and rebuild; CI builds clean and is unaffected.
Docker/CI parity (`ci.yml` jobs: backend, frontend, integration, docker, security — first four are required status checks; `security` (#34 CodeQL + `npm audit --omit=dev --audit-level=high` gate) must still be added to branch protection):
```bash
docker compose -f docker-compose.yml config --quiet
docker compose -f docker-compose.dev.yml config --quiet
docker compose -f backend/docker-compose.yml config --quiet
```
GitHub Actions workflow `.github/workflows/ci.yml` mirrors `.gitlab-ci.yml` job-for-job (backend, frontend, integration, docker, security). All `uses:` are SHA-pinned (`#34`; Dependabot `.github/dependabot.yml` proposes bumps) and the `security` job's audit gate (`--omit=dev`, blocking at high+) is mirrored in GitLab — CodeQL/SHA-pinning are GitHub-only. `.gitlab-ci.yml` + `ops/ci/README.md` remain as reference for the former self-hosted GitLab runner.

## API / auth conventions

- Global prefix `/api/v1` excluding `GET /health`, `/ready`. Swagger at `/docs` (open only in dev/non-production; production lockdown done — issue #3 / PR #9).
- Protected routes: `Authorization: Bearer <access-jwt>` (`typ: access`, HS256). `Bearer <user-uuid>` works **only** in `development`/`test` (see `common/auth/auth.guard.ts`) — never depend on it in prod paths or docs.
- Rate limits: default 120/60s; login/register/password-reset + email resend 10/60s; chat messages 20/60s; health + billing webhook skipped. Shape: `429 { statusCode:429, code:"RATE_LIMIT" }`. Parent invite-code guessing (#23): 5 failed `childInviteCode` submissions per parent account lock it for 15 min (`429 code:"TOO_MANY_ATTEMPTS"`, Redis-backed counter `novis:profile:invite-*`, in-memory in test); new invite codes are 8 chars, legacy 4-char codes still accepted, and links stay pending (`verifiedAt=null`) until the student approves.
- `ValidationPipe(whitelist, forbidNonWhitelisted, transform)` — unknown DTO fields 400.
- Graceful shutdown (#25): `main.ts` calls `enableShutdownHooks(['SIGTERM','SIGINT'], { useProcessExit: true })` (exit 0 after drain — without the option Nest re-kills itself → 143); root composes give `api` `stop_grace_period: 15s`. Nest close order is destroy → before-shutdown → HTTP dispose → shutdown hooks, so Prisma/Redis disconnect in `onApplicationShutdown` (never `onModuleDestroy` — that would cut in-flight requests before drain) and chat SSE streams abort via the global `ShutdownSignalService` (`common/lifecycle/`) in `beforeApplicationShutdown`.
- Billing: `fake` gateway + `POST /billing/sandbox/complete` exist only non-prod (404 in prod; use-case throws `SANDBOX_DISABLED`). Real flow: `POST /billing/checkout` → `GET /billing/callback/zarinpal` (`outcome=cancelled|gateway_failed|missing_authority|not_found|already_processed|paid`) → `POST /billing/webhooks/zarinpal` (idempotent). Checkout requires `EMAIL_NOT_VERIFIED`-free account + `acceptedTerms`. Plans: `student_monthly` / `student_yearly`.
- Pino redacts `authorization`/`cookie`; never send tokens, cookies, chat text, or upload contents to logs/error reporting (rule, enforced in #15).
- Frontend `lib/api/client.ts`: single 401 retry with cross-tab refresh lock; no refresh attempt on `/auth/{login,register,refresh,logout,password,email/verify}`.
- Tutor chat SSE (#38): every turn carries an `AbortSignal` (`lib/api/chat.ts` optional third arg, also on the 401-retry fetch); `ChatWorkspace` aborts on unmount/thread switch/new turn and never restores state or shows errors from a silently-aborted turn. A 90s no-chunk stall (`lib/chat/stream-stall.ts`) aborts as a distinct stall and shows «پاسخ معلم هوشمند کامل نشد.» with a retry that resends the failed payload once (the failed optimistic message was already restored away); optimistic image object URLs are revoked on every settle path.
- Destructive/consequential frontend actions go through the shared `ConfirmDialog` (`components/ui/ConfirmDialog.tsx`, #37) — never `window.confirm`, never delete/submit/apply on a single click. The dialog owns the focus trap, Escape/backdrop cancel, body scroll-lock, focus return to the opener, and `busy` disabling both buttons; callers supply title/description (with the item name and irreversibility), confirm/cancel labels, and handlers. All other layered surfaces (drawers, form dialogs, popovers, sheets) use the same `useFocusTrap` primitive (`lib/a11y/focus-trap.ts`, #39) instead of re-implementing trap/Escape/scroll-lock.
- Touch targets are at least 44×44px (#45): icon-only buttons/links use `min-h-11 min-w-11` while the visual icon size stays unchanged, `.btn-compact` is 44px tall, and adjacent targets keep ≥8px spacing. Decorative icon tiles (`<span>`) inside an already-44px parent are exempt; never shrink a target back to `h-8`/`h-9`.

## Knowledge map

- Module → files → entry points → tests: `docs/architecture/codebase-map.md` (verified; fix it when you move code). Doc index + historical-file labels: `docs/README.md`.
- Agent topology and slash-command flow: `.opencode/README.md`. Project specialists (`novis-*`) take precedence over the reusable global subagents (`project-explorer`, `architecture-analyst`, `implementation-engineer`, `test-engineer`, `code-reviewer`, `documentation-engineer`); the global `engineering-orchestrator` is the fallback coordinator outside this repo's workflow.
