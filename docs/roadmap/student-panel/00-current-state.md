# 00 — Current state audit

Evidence-backed snapshot of the student panel at audit time. Use this to avoid rebuilding what exists and to confirm the gap before starting a phase.

- Audit date: **2026-12-08**
- Checkout: local (`NOVIS_WHERE=local`), no server access assumed
- Method: read routes, modules, Prisma schema, controllers, frontend workspaces

## What already exists and should be reused

| Capability | Evidence | Reuse |
|---|---|---|
| JWT auth guard + roles | `backend/src/common/auth/auth.guard.ts`, `backend/prisma/schema.prisma` (`UserRole`) | every new endpoint |
| Module facades | `backend/src/modules/analytics/application/assemble-progress.use-case.ts` | cross-module composition |
| SSE streaming + nginx config | `backend/src/modules/ai-tutor/ai-tutor.controller.ts` (send), `nginx/default.conf` | tutor stream; messenger polling |
| Uploads + MinIO | `backend/src/modules/media/`, `common/http/register-multipart.ts` | RAG source files, later attachments |
| Persian PDF + font | `backend/src/modules/analytics/infrastructure/weekly-report.pdf.ts`, `assets/NotoNaskhArabic-Regular.ttf` | report cards and exports |
| Exam builder + bank | `backend/src/modules/exam/`, `frontend/src/components/exams/` | extend to attempts/analysis |
| Tasks + calendar | `backend/src/modules/workspace/`, `frontend/src/lib/calendar/jalali.ts` | study planner + study sessions |
| Curriculum catalog | `frontend/src/lib/curriculum/*`, `backend/src/modules/ai-tutor/domain/subjects.ts` | RAG filters, planner inputs |
| pgvector image | `docker-compose.yml`, `docker-compose.dev.yml`, `backend/docker-compose.yml` | vector storage |

## Gap matrix for the eight requested capabilities

### 1. Operational widget desktop — missing

- `/home` renders one fixed layout: `frontend/src/app/home/page.tsx` → `HomeDashboard` → `StudentDashboard`.
- No widget registry, ordering, visibility, or persisted preferences.
- No aggregate endpoint: the page calls `GET /dashboard/student` only, then individual widgets fetch separately (e.g. `TodayTasksCard` calls `/tasks`).
- `AppShell` desktop/mobile navigation has six items and no room for new routes; the mobile bottom bar renders **all** items (`AppShell.tsx` bottom nav), so adding pages overflows.

### 2. Agent tutor with RAG — missing

- `LlmProvider` exposes only `complete` and `stream` (`backend/src/modules/ai-tutor/infrastructure/llm/llm.provider.ts`).
- The OpenAI-compatible adapter sends only `model`, `temperature`, `stream`, `messages` (`openai-compatible.llm.provider.ts`). No `tools`, `tool_choice`, or `response_format`.
- Chat prompt is a static Socratic system prompt (`ai-tutor/domain/prompt-policy.ts`) plus conversation history.
- No embedding provider, no vector column, no `CREATE EXTENSION vector` migration; `docs/technical-architecture.md` states RAG is not indexed.
- No citations on assistant messages (`Message.metaJson` is unused for retrieval).

### 3. Exam taking, grading, and analytics — missing

- Schema has `QuestionBankItem`, `Exam`, `ExamQuestion`, `ExamCreationQuota` only (`schema.prisma`). There is **no** attempt or answer model.
- `ExamController` supports list/create/generate/get/pdf/update/delete. There is no start/submit/result endpoint.
- `ExamDetailWorkspace` is read-only and even shows `correctKey` in the builder detail view.
- Dashboard score is derived exclusively from chat volume and conversation counts (`assemble-progress.use-case.ts` pulls `listProgressConversations` + `listQuestionEvents`; `build-progress.ts` computes scores from those events).
- No per-question difficulty, distractor distribution, topic accuracy, or score trend.

### 4. Conversation history — partially exists

- Exists: list summaries (`GET /conversations`), open one (`GET /conversations/:id`), delete (`DELETE /conversations/:id`), sidebar with relative time and preview (`ChatSidebar.tsx`).
- Missing: search, pagination, rename, archive, dedicated history page, message pagination, export.
- `Conversation` has `lastMessageAt` and an index; no `archivedAt`.

### 5. Demo messenger — missing

- No direct-message models, module, routes, or UI.
- No WebSocket gateway (`grep` finds none); SSE exists only for tutor messages.
- No unread badge or notification surface.

### 6. Agent-driven study planning — missing

- The dashboard’s `studyPlan` is a 3-item list generated from weak chat topics (`build-progress.ts` → `buildStudyPlan`), not an agent plan and not persisted.
- Tasks are manual CRUD (`workspace.controller.ts`); no generation, draft, or apply flow.
- No `StudyPlan` model, no LLM tool for planning, no capacity/constraint handling.

### 7. Study-hours logging — missing

- `Task.estimatedMinutes` and `Task.completedAt` are the only time-related fields (`workspace/domain/task.ts`).
- `buildTaskSummary` only sums **estimated** minutes for today (`workspace/domain/tracking.ts`).
- No actual session model, timer, daily/weekly stats, subject breakdown, or study target.

### 8. Rank/score estimate and report card — missing

- No `RankBenchmark`, estimate, or report-card endpoint/model.
- Existing PDF is the parent weekly report only.
- No cohort distribution beyond the synthetic peer average computed from chat events.

## Existing conventions to copy

- Use case naming: `application/<verb>-<noun>.use-case.ts`; facade `application/<module>.facade.ts`.
- Repository: interface in `infrastructure/persistence/<x>.repository.ts`, Prisma implementation in `prisma-<x>.repository.ts`, in-memory double in `testing/`.
- Controller: `@ApiTags`, `@ApiBearerAuth`, `@UseGuards(AuthGuard)`, `@UseFilters(<Module>ExceptionFilter)`, DTO serializers exported as functions.
- Domain errors: `<Module>DomainError` with a code union; controller filter maps to HTTP.
- Tests: co-located `*.spec.ts`, rootDir `src`; e2e only in `backend/test/app.e2e-spec.ts`.
- Frontend: `lib/api/*.ts` wraps axios `api` and maps errors to a typed `XError`; pages are thin server components that mount a `*Workspace` client component inside `AuthGuard` + `AppShell`.
- Persian text in UI; identifiers and code comments in English.

## Hard constraints discovered

1. Prisma has no native vector type; retrieval must use `$queryRaw` with a repository abstraction.
2. `Message` is taken by tutor chat — messenger models must be named `DirectMessage` / `MessageThread`.
3. CI e2e is a single file; append scenarios instead of creating suites.
4. No worker process: ingestion/autoreply must be in-process and replaceable later by BullMQ.
5. Curriculum is duplicated between frontend and backend; planner/RAG subject filters depend on both.
6. Mobile bottom navigation will overflow unless redesigned in phase 0.
7. `@dnd-kit` is not installed; drag-and-drop must be optional, not required for the desktop MVP.

## Quick evidence commands

```bash
grep -n "^model\|^enum" backend/prisma/schema.prisma
grep -rn "studyPlan\|studySession\|examAttempt\|embedding\|vector" backend/src --include=*.ts
grep -rn "MessageCircle\|messages" frontend/src/components/app/AppShell.tsx
sed -n '1,60p' backend/src/modules/ai-tutor/infrastructure/llm/llm.provider.ts
```
