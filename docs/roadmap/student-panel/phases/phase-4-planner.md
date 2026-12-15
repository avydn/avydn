# Phase 4 — Agent-driven study planner

- **Status:** done
- **Goal:** generate a weekly study plan from real signals with an LLM agent, let the student review/edit it, then apply it as tasks.
- **Depends on:** phase 1 (study), phase 2 (exam signals), phase 3 (agent runner/RAG)
- **Estimate:** 7–9 days
- **Feature mapping:** capability 6 (agent-driven planning); feeds the desktop widget

## Preconditions

- [ ] Study sessions and stats live (phase 1)
- [ ] Exam attempts/signals live (phase 2)
- [ ] `AgentRunner` and tools live (phase 3)
- [ ] `StudyPlan`/`StudyPlanItem` tables exist (phase 0)

## Tasks

### 1. Domain

- [ ] `backend/src/modules/workspace/domain/study-plan.ts`: item/day capacity validation (≤ cap/day, ≤ 3 items/day, no days off), title/subject/duration bounds, week start normalization (Saturday), apply-eligibility (`draft` only).
- [ ] `backend/src/modules/workspace/domain/plan-validation.ts`: Zod schema for the agent JSON output; normalize/repair safe issues; reject invalid.
- [ ] Specs: capacity, caps, days off, bad JSON, duplicate days, empty items, week boundaries.

### 2. Persistence

- [ ] `StudyPlanRepository` interface + Prisma + in-memory double.
- [ ] Methods: `createDraft`, `findByIdForStudent`, `list`, `updateDraft`, `apply` (transaction creating tasks), `archiveActive`.
- [ ] `apply` is transactional and idempotent (re-apply returns existing tasks).

### 3. Agent planning

- [ ] Planner tool `get_curriculum_topics` (shared catalog; keep frontend duplicate in sync if changed).
- [ ] Planner tool `get_available_capacity` (existing tasks/sessions in the week).
- [ ] Planner tool `create_study_plan_draft` (strict schema, terminal).
- [ ] `generate-study-plan.use-case.ts`: gather signals via facades, build the planner system prompt (Persian), call `AgentRunner(mode="planner", responseFormat=json_object)`, validate with Zod, persist draft.
- [ ] Capacity defaults: 60 minutes/day if not provided; max 480.
- [ ] Rule-based fallback when LLM is unavailable or output invalid: 3 items/day from weak topics, respecting capacity.
- [ ] `apply-study-plan.use-case.ts`: transaction → tasks, archive previous active plan for the same week, status `active`.
- [ ] Specs: agent draft, invalid output fallback, apply transaction rollback, idempotent apply, capacity violations rejected.

### 4. API

- [ ] `StudyPlanController` (`/study/plans`) with generate/list/get/patch/apply/delete from `03-api-contracts.md`.
- [ ] DTOs + Swagger + exception filter.
- [ ] `modelMeta` stores model/steps/tools/latency only — no prompt content.
- [ ] Authorization: student only, own plans.

### 5. Facade integrations

- [ ] `WorkspaceFacade.getActivePlanToday(studentId)` for desktop.
- [ ] `AnalyticsFacade` passes weak topics/exam signals into the planner (via use case inputs, not by importing repositories).
- [ ] Ensure no module cycle: planner use case lives in workspace and receives signals through a small input object built by the controller/facade composition; if a cycle appears, move orchestration to analytics or an application service.

### 6. Frontend

- [ ] `lib/api/planner.ts` + `lib/planner/types.ts`.
- [ ] `/planner` page + `PlannerWorkspace`, `PlanForm`, `PlanDraftTable`, `PlanStatus`.
- [ ] Step indicator while generating; disable form; error banner on fallback.
- [ ] Inline edit/add/remove items with live per-day totals and over-capacity warning.
- [ ] Apply confirmation → success → links to `/tasks` and `/home`.
- [ ] Existing plans list with status; active plan highlighted.
- [ ] Desktop `activePlan` widget + "چرا این برنامه؟" rationale.
- [ ] Empty/loading/error states; mobile table → stacked cards.

### 7. E2E

- [ ] Generate with fake LLM → draft respects capacity and days off.
- [ ] Edit draft → apply → exactly N tasks created.
- [ ] Second apply does not duplicate tasks.
- [ ] Invalid agent JSON → rule-based draft, still applicable.
- [ ] Unauthorized student cannot read/apply another plan.

## Acceptance criteria

- [ ] Plan is built from real weak topics, upcoming exams, and available capacity.
- [ ] Student can review/edit before anything is written to tasks.
- [ ] Apply is atomic and idempotent; no partial task sets.
- [ ] Fallback works without an LLM key.
- [ ] Desktop shows today's plan items from the active plan.
- [ ] Gates green.

## Out of scope

- Auto-rescheduling when the student falls behind (future).
- Teacher-assigned plans.
- Notifications/reminders.
- Drag-and-drop plan editing.

## Verification

```bash
cd backend && npm run lint:check && npm run test:ci && npm run build
npm run test:e2e -- --runInBand --forceExit
cd ../frontend && npm run lint && npm run build
```

## Suggested PRs

1. `feat(planner): study plan domain and persistence`
2. `feat(planner): agent generation and apply flow`
3. `feat(planner): planner UI and desktop widget`

## Progress log (2026-12-10) — done

- Workspace: `study-plan` + `plan-validation` domains, `StudyPlanRepository` (Prisma + in-memory), draft/list/get/patch/apply/delete use cases, transactional idempotent apply, `getActivePlanToday` facade.
- Analytics: `GenerateStudyPlanUseCase` gathers weak topics/exam signals/capacity, calls `AgentRunner(mode=planner, json_object)`, validates output, persists a draft, and falls back to a rule-based draft. `/study/plans/*` controller.
- Desktop `activePlan` widget now renders real items; frontend `/planner` with capacity-safe inline editing and apply confirmation.
- Verified: unit specs, e2e generate → patch → apply → no duplicate tasks, unauthorized read denied, frontend lint/build.
