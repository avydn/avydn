# Phase 0 — Foundations

- **Status:** done
- **Goal:** land the additive schema, configuration flags, navigation shell, widget primitives, and shared access helpers so later phases can ship without rework.
- **Depends on:** none
- **Estimate:** 3–4 days
- **Feature mapping:** enables all; directly serves capability 1 (desktop shell)

## Preconditions

- [ ] `sh ops/staging/env-detect.sh` run; environment recorded (`local` expected)
- [ ] `main` is green; no unrelated local changes
- [ ] Read `00-current-state.md`, `01-architecture.md`, `02-data-model.md`

## Tasks

### 1. Schema and migrations

- [ ] Add to `backend/prisma/schema.prisma`: `StudySession`, `StudyPlan`, `StudyPlanItem`, study enums; `Student.dashboardPrefsJson`, `Student.weeklyStudyTargetMinutes`, relations; `Task` relations; `Conversation.archivedAt`; `RankBenchmark`; messaging models/enums; `Exam.access`, `Exam.durationMinutes`, attempt models.
- [ ] Split migrations exactly as in `02-data-model.md` (six small migrations). Use `migrate dev --create-only` for the knowledge migration so `CREATE EXTENSION vector` and the HNSW index can be added manually.
- [ ] Keep generated client out of git (`backend/src/generated/prisma-client` is gitignored).
- [ ] Verify on a clean DB and on a DB with existing rows.

Files: `backend/prisma/schema.prisma`, `backend/prisma/migrations/<date>_*/migration.sql`, `backend/prisma/seed-rank-benchmarks.ts` (skeleton; full seed in phase 6).

### 2. Configuration

- [ ] Extend `backend/src/common/config/env.validation.ts` with `RAG_ENABLED`, `EMBEDDING_*`, `RAG_TOP_K`, `RAG_MIN_SCORE`, `AGENT_*`, `EXAM_ESSAY_LLM_GRADING`, `MESSAGING_DEMO_AUTOREPLY`, `RANK_ESTIMATION_ENABLED` (Zod, safe defaults, no new prod hard-fail).
- [ ] Map them in `configuration.ts` under `rag`, `agent`, `exam`, `messaging`, `analytics`.
- [ ] Add to `.env.example`, `.env.dev.example`, `.env.staging.example`, and the `api` service env in `docker-compose.yml` (pass-through, no secrets committed).
- [ ] Add an `env.validation.spec.ts` case for each new flag default and for invalid values.

Files: `backend/src/common/config/env.validation.ts`, `configuration.ts`, `env.validation.spec.ts`, env examples, `docker-compose.yml`.

### 3. Shared access helpers

- [ ] Add role/ownership helpers where they belong (e.g. `modules/profile/application/role-access.ts` extension or per-module `access.ts`): `assertStudent`, `assertParentOfVerifiedChild`, `assertStaff`, `assertResourceOwner`.
- [ ] Reuse existing `ParentStudentLink` verification; no new trust path.
- [ ] Unit test denial paths.

Files: new `*.access.ts` or extensions of existing `role-access.ts` / `resolve-student.ts`; specs.

### 4. Navigation shell

- [ ] Update `AppShell.tsx` `navItemsFor` for students: خانه، معلم، برنامه‌ریزی، مطالعه، آزمون‌ها، پیام‌ها، کارنامه، اشتراک، پروفایل.
- [ ] Mobile bottom nav: 5 primary + «بیشتر» sheet (پیام‌ها/کارنامه/اشتراک/پروفایل/خروج). Remove the current "render all" behavior.
- [ ] Add `titles` entries for `/study`, `/planner`, `/messages`, `/reports`, `/exams/...`, `/chat/history`, `/admin/knowledge`.
- [ ] Add student links only (do not change parent/staff nav beyond a knowledge link for platform admin).
- [ ] Keep `aria-current`, focus states, and reduced-motion behavior.

Files: `frontend/src/components/app/AppShell.tsx` (+ small `MoreSheet` component).

### 5. Desktop primitives

- [ ] Create `frontend/src/lib/desktop/types.ts` with `WidgetId`, `DashboardPrefs`, `DesktopResponse` matching `03-api-contracts.md`.
- [ ] Create `frontend/src/lib/api/desktop.ts` following `lib/api/dashboard.ts` error mapping.
- [ ] Create `WidgetShell`, `WidgetGrid`, `CustomizeDrawer` skeletons with loading/error/empty states (no data widgets yet).
- [ ] Add placeholder `/home` student branch behind the new `StudentDesktop` shell (can render the existing dashboard content initially) so navigation is testable.

Files: `frontend/src/components/desktop/*`, `frontend/src/lib/api/desktop.ts`, `frontend/src/lib/desktop/types.ts`, `frontend/src/components/app/HomeDashboard.tsx`.

### 6. Preferences contract

- [ ] Implement `GET/PUT /dashboard/prefs` in the analytics module using `Student.dashboardPrefsJson`; server-side whitelist and defaults.
- [ ] Unit test normalization (unknown id dropped, missing appended, order clamped).
- [ ] Do not expose raw JSON to the client.

Files: `backend/src/modules/analytics/application/{get,update}-dashboard-prefs.use-case.ts`, controller, DTO, spec.

## Acceptance criteria

- [ ] `npx prisma validate` passes; all six migrations apply on a clean DB.
- [ ] Backend boots with no new env vars set.
- [ ] Mobile nav shows exactly 5 tabs + more sheet at 360px; no horizontal overflow.
- [ ] `/home` still renders for student/parent/staff; new nav links resolve to placeholder pages or 404 handled gracefully.
- [ ] `GET/PUT /dashboard/prefs` round-trips and rejects unknown widget ids.
- [ ] Lint/tests/build green both sides.

## Out of scope

- Any widget fetching real data (phase 1+).
- Page bodies for study/planner/messages/reports.
- Messenger models beyond the schema.

## Verification

```bash
cd backend && npx prisma validate && npm run lint:check && npm run test:ci && npm run build
cd ../frontend && npm run lint && npm run build
cd .. && docker compose -f docker-compose.yml config --quiet
```

## Suggested PR

`feat(foundations): additive schema, feature flags, nav shell, desktop primitives`
