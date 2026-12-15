# Phase 2 — Exam attempts, scoring, and analytics

- **Status:** done
- **Goal:** students can take practice exams, get auto-graded results, and see exam analytics; creators get per-question analysis.
- **Depends on:** phase 0
- **Estimate:** 8–10 days
- **Feature mapping:** capability 3 (exam builder + grade/exam analytics)

## Preconditions

- [x] Phase 0 merged (schema + navigation)
- [x] Existing exam builder and question bank still green

## Tasks

### 1. Domain

- [x] `backend/src/modules/exam/domain/attempt.ts`: statuses, transitions (`in_progress → submitted → graded`), one-active-attempt rule, timer/duration helpers.
- [x] `backend/src/modules/exam/domain/scoring.ts`: MC grading, blanks, essay handling, decimal rounding, counts, percent, topic breakdown.
- [x] `backend/src/modules/exam/domain/exam-access.ts` (or extend `question-access.ts`): `owner|cohort|public` policy with parent/creator rules.
- [x] `backend/src/modules/exam/domain/analytics.ts`: distribution buckets, per-question correct rate, misconception (most-picked wrong choice), topic rates, timeline.
- [x] Specs for every rule, including denial and idempotency.

### 2. Persistence

- [x] `ExamAttemptRepository` interface + Prisma + in-memory double.
- [x] Methods: `createAttempt`, `findAttemptForStudent`, `findActiveAttempt`, `saveAnswers`, `submit`, `listAttemptsForExam`, `listAttemptsForStudent`, `attemptStats`.
- [x] Efficient queries for analysis (aggregate in SQL where obvious; no N+1).
- [x] Extend `ExamRepository` for `access`, `durationMinutes`, and public/cohort lists.

### 3. Use cases

- [x] `start-exam-attempt.use-case.ts` (access + one active + snapshot maxScore).
- [x] `save-attempt-answers.use-case.ts` (ownership, in-progress, question belongs to exam, choice validation).
- [x] `submit-exam-attempt.use-case.ts` (idempotent, scoring, duration).
- [x] `get-exam-attempt.use-case.ts` (taker serializer, no key).
- [x] `get-exam-result.use-case.ts` (key only after submit).
- [x] `list-exam-attempts.use-case.ts` (creator/staff).
- [x] `get-exam-analysis.use-case.ts`.
- [x] `get-student-exam-analytics.use-case.ts`.
- [x] Facade methods for analytics/planner: `getStudentExamSignals`, `getRecentAttempts`.

### 4. Controllers, DTOs, serializers

- [x] Extend `exam.controller.ts` or add `exam-attempts.controller.ts` with the routes from `03-api-contracts.md`.
- [x] Add `serializeExamForAttempt` that strips `correctKey`, `essayRubric`, `source`, `visibility`.
- [x] Extend `CreateExamDto`/`GenerateExamDto` with `access` and `durationMinutes`.
- [x] Autosave throttle 60/60s; submit idempotent.
- [x] Tests: serializer never leaks keys; 403/404 for wrong access; conflict after submit.

### 5. Integrate with analytics

- [x] Add `examPerformance` to the progress payload (additive): attempts count, average percent, last score, topic accuracy.
- [x] Make `build-progress` accept exam signals; keep existing score fields/behavior for clients that only use chat data (adjust gradually, documented in the DTO).
- [x] Desktop `lastExamScore` and `nextExam` sections now populate.

### 6. Frontend

- [x] Extend `lib/api/exams.ts` and `lib/exams/types.ts` with attempt/result/analysis types.
- [x] `ExamTabs`: my exams / take / analytics.
- [x] `ExamTakeWorkspace`: navigator, timer, debounced autosave, submit confirm, unload guard, no key rendering.
- [x] `ExamResultWorkspace`: score ring, counts, per-question review, essay pending, topic CTA.
- [x] `ExamAnalyticsWorkspace`: student trend + teacher analysis (role-aware).
- [x] Update `ExamDetailWorkspace` with "شروع آزمون" when allowed.
- [x] Loading/error/empty states; mobile layout.

### 7. PDF (optional in this phase)

- [ ] Single-attempt result PDF using the existing font/RTL helper. *(deferred — optional in this phase)*
- [ ] Filename: `novis-exam-result-<attemptSlug>.pdf`.

### 8. E2E

- [x] Create public exam → start → autosave → submit → result shows key → analysis counts.
- [x] Before submit, response has no key.
- [x] Non-owner student/parent denied.
- [x] Double submit returns the same result.

## Acceptance criteria

- [x] Student can take a ready public/cohort exam end-to-end.
- [x] Auto-grading is correct for correct/wrong/blank; essays are not auto-scored.
- [x] Answer key is never exposed before submit (unit + e2e).
- [x] Creator sees participant list and per-question analysis; unrelated users get 403/404.
- [x] Exam signals feed the dashboard/desktop without breaking existing fields.
- [x] Gates green.

## Out of scope

- Proctoring, anti-cheat, scheduled high-stakes exams.
- LLM essay grading (flag exists, implementation later).
- Assignment model (see decision D2).

## Verification

```bash
cd backend && npm run lint:check && npm run test:ci && npm run build
npm run test:e2e -- --runInBand --forceExit
cd ../frontend && npm run lint && npm run build
```

## Suggested PRs

1. `feat(exam): attempt domain, scoring, and access policy`
2. `feat(exam): attempt endpoints and analytics`
3. `feat(exam): take/result/analysis UI`

## Progress log (2026-12-09)

- Backend: attempt/scoring/access/analytics domains + specs; `ExamAttemptRepository` (Prisma + in-memory); start/save/submit/get/result/list/analysis/student-analytics use cases; taker serializer that strips `correctKey`, `essayRubric`, `source`, `visibility` before submit; `exam-attempts.controller.ts` with the documented routes, 60/60s autosave throttle and 409 `ATTEMPT_SUBMITTED`; additive `examPerformance` in progress, plus real `nextExam`/`lastExamScore` desktop widgets with isolated failures.
- Additive route `GET /exams/available` lists ready public/cohort/owned exams for the take tab using the key-free taker serializer.
- Contract decisions: `percent = score / maxScore` rounded to 2 decimals with essay points retained in `maxScore`; essays are never auto-scored (`grader=null`, `isCorrect=null`, pending flag in the result); cohort = same grade as the exam and the intended student's track when known; `answersSavedAt = attempt.updatedAt`; `POST attempts` returns 201 for a new attempt and 200 when resuming an active one.
- Frontend: `ExamTabs` (mine/take/analytics), `/exams/[id]/take` with navigator + timer + 1.8s debounced autosave + submit confirm + unload guard, `/exams/attempts/[attemptId]/result`, `/exams/analysis`, start CTA on exam detail with key hidden from students, and real desktop widgets.
- Verification (local, `NOVIS_WHERE=local`): backend `npm run lint:check`, `npm run test:ci` (58 suites / 345 tests), compile check via `npx tsc -p tsconfig.build.json --noEmit`, `npx prisma validate`, and e2e (11/11, including the full public-exam flow) all green; frontend `npm run lint` and `npm run build` green with all three new routes. `npm run build` on backend was not run because `backend/dist` is root-owned on this machine (EACCES); the same TypeScript compile was verified with `tsc --noEmit`.
- No deploy or remote migration was run. Optional single-attempt PDF remains deferred.
