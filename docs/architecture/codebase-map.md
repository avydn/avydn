# Novis codebase map

Evidence-backed module index. Commands, gates, and conventions live in the root `AGENTS.md` — this file only maps **what lives where** so agents can find owners fast. Every path below was verified against the tree; if a path stops existing, fix this file when you touch that code.

## Backend — `backend/src/` (NestJS 11 + Fastify, prefix `/api/v1`, `main.ts` → `app.module.ts`)

| Module | Owns | Entry / key files | Tests |
|---|---|---|---|
| `common/auth` | JWT guard, `Bearer <uuid>` dev/test bypass | `auth.guard.ts` (+ `auth.guard.spec.ts`) | `auth.guard.spec.ts` |
| `common/config` | env validation, boot hard-fails | `env.validation.ts`, `configuration.ts` | `env.validation.spec.ts` |
| `common/http` | throttler/rate limits, multipart | `rate-limit.spec.ts`, `register-multipart.ts` | `rate-limit.spec.ts` |
| `common/lifecycle` | graceful shutdown signal (#25): global `ShutdownSignalService` aborted in `beforeApplicationShutdown`; SIGTERM/SIGINT hooks + exit 0 in `main.ts`; Prisma/Redis disconnect in `onApplicationShutdown` (after HTTP drain) | `shutdown-signal.service.ts`, `shutdown.module.ts` | `shutdown-signal.service.spec.ts` |
| `common/logging` | Pino, error reporting, redaction | `error-report.ts` | `pino-transport.spec.ts`, `error-report.spec.ts` |
| `modules/identity` | register/login/refresh/logout, password reset, email verify | `application/`, `dto/`, `infrastructure/` | `testing/` + `*.spec.ts` |
| `modules/profile` | user profile, student onboarding, invite codes (8-char new / 4-char legacy accepted, #23), parent-child link pending student approval (`GET /me/parent-requests`, `POST /me/children/:linkId/approve`; `requireLinkedChild` rejects `verifiedAt=null`; pending `/me/children` summaries withhold child email/inviteCode via `toChildSummary`), per-parent invite-guessing lock (5 failures/15 min → 429 `TOO_MANY_ATTEMPTS`, Redis store, in-memory in test), weekly study target | `application/{approve-parent-link,list-pending-parent-links}.use-case.ts`, `infrastructure/invite-attempts/`, `dto/` | `testing/` + `*.spec.ts` (incl. invite store specs) |
| `modules/media` | uploads, RustFS (S3) signed URLs | `application/`, `infrastructure/` | `testing/` + `*.spec.ts` |
| `modules/billing` | Zarinpal checkout/callback/webhook, fake gateway (non-prod only), plans, refunds (#6: payer request → `platform_admin` review → gateway refund; see `docs/architecture/billing-refund.md`) | `application/{request,review,list}-refund*.ts`, `domain/refund-eligibility.ts`, `dto/` | `testing/` + `*.spec.ts` (incl. `refund.use-cases.spec.ts`) |
| `modules/ai-tutor` | conversations (list/search/rename/archive/export), Socratic tutoring with tool-calling agent, quotas, async OCR on BullMQ/Redis (#7: upload enqueues, `OcrProcessor`/`ProcessOcrJobUseCase` runs retries, status via `GET :id/attachments/:attachmentId/ocr-status`; fake queue in test env), SSE `tool`/`citations` events | `application/agent/{agent-runner,tutor-tools}.ts`, `application/{send-message,list-conversations,update-conversation,process-ocr-job}.use-case.ts`, `infrastructure/llm/`, `infrastructure/ocr/{ocr-queue,bullmq-ocr-queue,ocr.processor,ocr-provider.factory,tesseract.ocr.provider}.ts` + bundled `infrastructure/ocr/tessdata/{fas,eng}.traineddata` (#22 offline OCR; `LICENSE.txt` provenance), `domain/{subjects,prompt-policy,conversation-title}.ts` | `testing/` + `*.spec.ts` (incl. `ocr-queue.spec.ts`, `tesseract.ocr.provider.spec.ts`) |
| `modules/knowledge` | document ingestion (PDF/text), chunking, OpenAI-compatible/fake embeddings, pgvector retrieval + citations, admin CRUD/reindex/search | `application/`, `domain/chunking.ts`, `infrastructure/{embedding,extract,persistence}/`, `testing/` | `*.spec.ts` (chunking, ingest, search) |
| `modules/analytics` | dashboards, widget prefs, `/dashboard/desktop` aggregate, planner generation, rank estimate, report card + PDF, weekly PDF + Persian font asset | `application/planner/`, `application/{estimate-rank,get-report-card}.use-case.ts`, `domain/{desktop,rank-estimate,topic-catalog}.ts`, `infrastructure/report-card.pdf.ts`, `study-plan.controller.ts`, `assets/NotoNaskhArabic-Regular.ttf` | `testing/` + `*.spec.ts` |
| `modules/workspace` | tasks, study sessions/stats (`/study/*`), study plans (`/study/plans` persistence/apply), facades | `application/study-plan.use-cases.ts`, `domain/{study-plan,plan-validation}.ts`, `infrastructure/persistence/prisma-study-plan.repository.ts`, `testing/in-memory-study-plan.repository.ts` | `testing/` + `*.spec.ts` |
| `modules/messaging` | demo support threads, direct messages, unread/read state, non-prod autoresponder | `application/`, `domain/{thread,message}.ts`, `infrastructure/{persistence/support-account}/`, `messaging.controller.ts` | `testing/` + `*.spec.ts` |
| `modules/exam` | exams, question bank, attempts/autosave/auto-grading, exam analytics + student exam signals | `application/start-exam-attempt.use-case.ts`, `application/save-attempt-answers.use-case.ts`, `application/submit-exam-attempt.use-case.ts`, `application/get-exam-attempt.use-case.ts`, `application/list-exam-attempts.use-case.ts`, `domain/{attempt,scoring,exam-access,analytics}.ts`, `exam-attempts.controller.ts`, `dto/exam-attempt.dto.ts`, `dto/exam-attempt-response.dto.ts` | `testing/` + `*.spec.ts` |
| `modules/health` | `GET /health`, `/ready` (unprefixed) | module dir | — |
| `modules/mail` | console (dev) / SMTP (prod) mail driver | `domain/`, `infrastructure/` | `testing/` |
| `prisma/` | schema, migrations, question-bank seed | `schema.prisma`, `migrations/`, `run-seed-questions.cjs` | — |

Unit specs: co-located `*.spec.ts` under `backend/src` (rootDir `src`) across all modules including knowledge/messaging/planner/rank. E2E: single suite `backend/test/app.e2e-spec.ts` (needs live Postgres) covering study, exams, RAG citations, planner, messaging, rank/report, and history.

## Sync hazards (single-subtask updates, never two parallel edits)

- **Curriculum duplication**: `frontend/src/lib/curriculum/` (`grades.ts`, `subjects.ts`, `textbooks.ts`, `types.ts`, `index.ts`) ↔ `backend/src/modules/ai-tutor/domain/subjects.ts`.
- **Persian PDF font** must exist in both `backend/src/modules/analytics/assets/` and `dist/...` after build (CI asserts).
- **OCR tessdata** (#22) must exist in both `backend/src/modules/ai-tutor/infrastructure/ocr/tessdata/` and `dist/...` after build (CI asserts; `nest-cli.json` assets). Never reintroduce runtime language-data downloads — `TesseractOcrProvider` passes the bundled dir as `langPath`/`cachePath` with `gzip: false`.
- **HNSW knowledge index** (`knowledge_chunks_embedding_hnsw`, hnsw / `vector_cosine_ops`) lives only in raw SQL migrations — `schema.prisma` cannot express it (`Unsupported("vector(1536)")`). `20261208134803_messaging` dropped it as drift; `20261216130000_restore_knowledge_hnsw_index` restored it (#18). If `prisma migrate dev` generates a DROP for it, delete that line before committing; the e2e suite asserts the index (and planner use) after `migrate deploy`.

## Frontend — `frontend/src/` (Next.js 16, RTL Persian UI)

- `app/`: routes — `login`, `register`, `forgot-password`, `reset-password`, `verify-email`, `home`, `study`, `planner`, `messages`, `reports`, `admin/knowledge`, `admin/refunds`, `chat`, `chat/history`, `chat/[conversationId]`, `exams`, `exams/[id]/take`, `exams/attempts/[attemptId]/result`, `exams/analysis`, `question-bank`, `tasks`, `billing`, `billing/result`, `profile`, `terms`, `privacy`.
- `lib/`: `api/client.ts` (single 401 retry + cross-tab refresh lock), `auth`, `billing`, `chat`, `curriculum`, `dashboard`, `desktop`, `study`, `exams`, `tasks`, `planner`, `messaging`, `reports`, `knowledge`, `calendar`, `legal`.
- `components/desktop/`: prefs-ordered widget home (`StudentDesktop`, `WidgetGrid`, `WidgetShell`, `CustomizeDrawer`); `components/study/`: timer, session form/stats/list workspace; `stores/study-timer-store.ts` persists timer timestamps.
- `components/exams/`: builder/detail list plus `ExamTabs`, `ExamTakeWorkspace` (timer, debounced autosave, no key before submit), `ExamResultWorkspace`, `ExamAnalyticsWorkspace`.
- `components/planner/`, `messaging/`, `reports/`, `knowledge/`: planner draft table + capacity checks, two-pane messenger with 4s visibility-aware polling, rank/report cards + PDF download, admin knowledge workspace. `components/chat/ChatThread.tsx` renders `metaJson.citations` and transient `tool` status.
- `components/ui/ConfirmDialog.tsx`: shared accessible confirmation dialog (#37) — focus trap, Escape/backdrop cancel, body scroll-lock, focus return to the opener, `busy` disables both buttons; wired into the exam/chat/task/question/planner/study/knowledge destructive and consequential actions (no `window.confirm` anywhere in `frontend/src`).
- `stores/` (Zustand), `components/`, `contexts/`.

## Gateway — `nginx/default.conf`

Single public listener: `/health`, `/ready`, `/docs*`, `/api/` (prefix preserved) → `api:3001`; `/novis/` → RustFS path-style; `/` → `web:3000`. SSE needs buffering off + long timeouts. Baseline security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, HSTS — all `always`, plus `server_tokens off`, #24) are set at server level in `nginx/default.conf`; a location-level `add_header` would override (not merge with) them, so locations must not add headers without repeating these. `nginx/` is bind-mounted as a **directory** (`./nginx:/etc/nginx/conf.d:ro` in both composes) — never a single-file bind, which pins the host inode at container creation and hides `git checkout`'s rename-replacement from the running gateway forever (#24); `ops/staging/deploy.sh` step 3 additionally `nginx -t`+reloads after `up` so running workers load the checked-out content. Compose services carry per-service `mem_limit`/`cpus` ceilings and `security_opt: no-new-privileges:true` (#31; long-running services in `docker-compose.yml`/`docker-compose.dev.yml` plus the `backend/` infra stack, one-shots `storage-init`/`migrate` get `security_opt` only); every service in all three composes (one-shots included) also carries bounded json-file logging (`driver: json-file`, `max-size: "10m"`, `max-file: "3"`, #32) so container logs cannot grow without limit on the shared host disk, and nginx has a compose healthcheck (`wget http://127.0.0.1/`, 5s/5s/10) so `docker compose ps` reports it. The `backend/` host-API infra stack publishes Postgres/Redis/RustFS host ports on `127.0.0.1` only (#33) — the API runs on the host and reaches them via localhost, so nothing but nginx needs a LAN-facing bind.

## Sources of truth (do not duplicate)

- Behavior/commands/gates → root `AGENTS.md`.
- Agent topology → `.opencode/README.md`.
- Product history/intent → `docs/technical-architecture.md` (current) and `docs/edusmart-*.md` (historical, see `docs/README.md`).
- Staging ops → `ops/staging/README.md`; backup/restore → `ops/postgres/README.md`.
