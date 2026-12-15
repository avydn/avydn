# Phase 1 — Study sessions and widget desktop

- **Status:** done
- **Goal:** real study-hour tracking with stats, plus the operational widget home page backed by one aggregate endpoint.
- **Depends on:** phase 0
- **Estimate:** 6–8 days
- **Feature mapping:** capabilities 1 (desktop) and 7 (study hours)

## Preconditions

- [x] Phase 0 merged; migrations applied; nav shell live
- [x] `StudySession` table and `Student.weeklyStudyTargetMinutes` exist

## Tasks

### 1. Study domain

- [x] `backend/src/modules/workspace/domain/study-session.ts`: validation (subject known, duration 1..1440, start/end agreement, note/topic limits, focus 1..5), `overlapWarning` helper.
- [x] `backend/src/modules/workspace/domain/study-stats.ts`: daily/weekly aggregation, subject shares, streak, target scaling; pure functions with injectable `now`.
- [x] Specs: `study-session.spec.ts`, `study-stats.spec.ts` (empty range, Tehran boundaries, streak today/yesterday, share rounding).

### 2. Persistence and use cases

- [x] Repository interface + Prisma implementation + in-memory double for sessions.
- [x] Use cases: `create-study-session`, `update-study-session`, `delete-study-session`, `list-study-sessions`, `get-study-stats`.
- [x] Ownership: only the student's own sessions; parent read not needed in this phase.
- [x] `getStudyOverview(studentId, range)` on `WorkspaceFacade` for desktop/report reuse.

Files: `backend/src/modules/workspace/{application,domain,infrastructure/persistence,testing}/...`.

### 3. Controller and DTOs

- [x] `StudyController` (`@Controller('study')`) with the five endpoints from `03-api-contracts.md`.
- [x] DTO validation, pagination caps, `WorkspaceExceptionFilter` reuse or a dedicated study filter.
- [x] Swagger metadata + examples.
- [x] Tests: controller/use-case happy path and denial.

Files: `backend/src/modules/workspace/study.controller.ts`, `dto/study.dto.ts`, `dto/study-response.dto.ts`, `workspace.module.ts`.

### 4. Study target

- [x] Add `PATCH /profile/study-target` (or a dedicated prefs endpoint) to set `weeklyStudyTargetMinutes` (60..10080).
- [x] Unit test bounds and role.

Files: `backend/src/modules/profile/...`, DTO, spec.

### 5. Desktop aggregate

- [x] `GetDesktopUseCase` in analytics: `Promise.allSettled` over progress, study overview, active plan (empty until phase 4), exam signals (empty until phase 2), messaging unread (0 until phase 5), rank (null until phase 6).
- [x] Each section returns `ok | unavailable`; never throw for one failed source.
- [x] Merge with prefs order/visibility server-side.
- [x] `GET /dashboard/desktop` controller + DTOs.
- [x] Spec: partial failure isolation, prefs ordering, no exam/study data.

### 6. Frontend `/study`

- [x] `lib/api/study.ts` + `lib/study/types.ts`.
- [x] `StudyTimer` with persisted `startedAt` (`stores/study-timer-store.ts`), start/pause/stop, prefill form.
- [x] `SessionForm` (Jalali date via `ShamsiDateField`, subject select, duration/start-end, focus, optional task).
- [x] `StudyStats` cards + daily bars + subject breakdown.
- [x] `SessionList` edit/delete + pagination.
- [x] Empty/loading/error states; mobile layout at 360px.

### 7. Widget home

- [x] `StudentDesktop` uses `GET /dashboard/desktop`; render widgets in prefs order.
- [x] Widgets: greeting, studyToday, todayTasks, weeklyTrend, tutorQuickAsk (+ placeholders hidden for phases 2/4/5/6).
- [x] `CustomizeDrawer`: visibility + order, optimistic save, reset.
- [x] Refactor `TodayTasksCard` to accept data props so it does not double-fetch.
- [x] Deep links per `05-frontend-ux.md`.

### 8. E2E

- [x] Student creates a session → stats include it → desktop `studyToday` matches.
- [x] Unauthorized access to another student's session fails.

## Acceptance criteria

- [ ] A student can log a manual session and a timer session; both persist with correct minutes.
- [ ] Weekly/monthly stats and streak match the spec for seeded data.
- [ ] Home loads with one request; a forced failure of one section leaves the rest usable.
- [ ] Prefs survive reload and are normalized server-side.
- [ ] No layout shift/overflow at 360px; RTL and Jalali dates correct.
- [ ] Unit + e2e + lint + builds green.

## Out of scope

- Agent planner (phase 4), exam widgets with data (phase 2), unread data (phase 5), rank widget (phase 6).
- Cross-device timer sync.
- Study reminders/notifications.

## Verification

```bash
cd backend && npm run lint:check && npm run test:ci && npm run build
npm run test:e2e -- --runInBand --forceExit
cd ../frontend && npm run lint && npm run build
```

## Suggested PR

`feat(study): study sessions, stats, and widget desktop home`

## Progress log (2026-12-09)

- Done: study domain + specs, repository (Prisma/in-memory), five study use cases, `StudyController` + DTOs, workspace module/facade wiring, study target facade/module wiring, `GetDesktopUseCase` + `GET /dashboard/desktop` + partial-failure specs.
- Corrected a pre-existing flawed Tehran-boundary assertion in `study-stats.spec.ts`: it asserted a day outside the selected week range; it now checks both the day grouping and range exclusion.
- Fixed corrupt NUL bytes and wrong relative imports in `testing/in-memory-study-session.repository.ts` (left by the previous run).
- Verify so far: `npx jest src/modules/profile src/modules/workspace src/modules/analytics --runInBand` (all green); `study.controller.spec.ts` 6 tests green; `get-desktop.use-case.spec.ts` 5 tests green; dashboard HTTP spec includes desktop aggregate tests.
- Remaining: frontend `/study` + widget home, E2E scenarios, full lint/build/prisma/e2e gates.
- Contract decisions: `PATCH /me/study-target` body `{ weeklyStudyTargetMinutes }`, response `{ weeklyStudyTargetMinutes }`; `POST /study/sessions` response `{ session, overlapWarning }`; list response `{ items, page, pageSize, total, totalMinutes, from, to }`; desktop future-phase widgets are `null`/`[]` with `availability='unavailable'` and are hidden in the UI; `messagesUnread` is 0 but marked unavailable until phase 5.


## Final verification (2026-12-09, local checkout)

- `backend`: `npm run lint:check` clean; `npm run test:ci` 53 suites / 323 tests green; `npm run build` green; `npx prisma validate` green; `npx prisma migrate status` — 18 migrations, up to date; `NODE_ENV=test TZ=Asia/Tehran npm run test:e2e -- --runInBand --forceExit` — 10/10 green including the two new study scenarios.
- `frontend`: `npm run lint` clean; `npm run build` green (route `/study` present).
- root: all three `docker compose ... config --quiet` parity checks green.
- No deploy executed: local environment only (`NOVIS_WHERE=local`). Staging/production health checks remain human-gated ops proofs; no `ops-verify` issue was recreated.

### Files added/updated in phase 1

- Backend: `modules/workspace/{domain/study-*, application/*study*, application/workspace.facade.ts, application/study-access.ts, infrastructure/persistence/*study*, testing/in-memory-study-session.repository.ts, dto/study*.ts, study.controller.ts, study.controller.spec.ts, workspace.module.ts, workspace.controller.spec.ts}`, `modules/profile/{application/{get,update}-study-target.use-case.ts, application/role-access.ts, application/study-target.use-cases.spec.ts, dto/study-target.dto.ts, application/profile.facade.ts, profile.controller.ts, profile.module.ts, infrastructure/persistence/*profile.repository.ts, testing/in-memory-profile.repository.ts}`, `modules/analytics/{application/get-desktop.use-case.ts, application/get-desktop.use-case.spec.ts, application/analytics.facade.ts, domain/desktop.ts, dto/desktop-response.dto.ts, dashboard.controller.ts, dashboard.controller.spec.ts, analytics.module.ts}`, `test/app.e2e-spec.ts`.
- Frontend: `lib/study/{types.ts,time.ts}`, `lib/api/study.ts`, `stores/study-timer-store.ts`, `components/study/*`, `components/desktop/StudentDesktop.tsx`, `components/tasks/TodayTasksCard.tsx`, `app/study/page.tsx`.
- Docs: `docs/architecture/codebase-map.md`, `docs/technical-architecture.md`, this phase file.

### Decisions and caveats

- Study target route is `PATCH /api/v1/me/study-target` (`{ weeklyStudyTargetMinutes }`), not a separate prefs endpoint.
- `GET /dashboard/desktop` is one request. `Promise.allSettled` isolates progress, study and task sections; identity/prefs failures fail the whole request. Sections from phases 2/4/5/6 are `null`/`[]` with `availability='unavailable'` and hidden in the UI — no invented data.
- Timer persists timestamps in Zustand; elapsed time is derived, and stopping only prefills the form — it never auto-saves.
- Tehran (+03:30) day keys and Jalali form dates are used throughout; no DST dependency.
