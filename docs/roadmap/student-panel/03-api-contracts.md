# 03 — API contracts

Prefix `/api/v1` unless stated. All routes are protected by `AuthGuard` and documented with `@ApiTags`, `@ApiOperation`, DTOs, and response types. Unknown body fields return 400 (global `ValidationPipe`).

Roles: **S** student, **P** parent (linked/verified child), **T** teacher, **A** platform admin. "owner" means the student who owns the record or a verified parent of that student.

Pagination convention for new list endpoints:

```ts
{ items: T[], page: number, pageSize: number, total: number }
```

Query: `page` (default 1, min 1), `pageSize` (default 20, max 50). Reject unknown enum values.

Error shape stays as the module filters already produce:

```json
{ "statusCode": 404, "code": "NOT_FOUND", "message": "..." }
```

## 1. Desktop

### `GET /dashboard/desktop` — S

One aggregate payload. Each section is independently nullable.

```ts
type DesktopResponse = {
  student: { id: string; fullName: string; grade: number | null; track: string | null };
  prefs: DashboardPrefs;
  widgets: {
    greeting: { streakDays: number; overallScore: number; weeklyDelta: number };
    studyToday: { minutes: number; targetMinutes: number | null; weekMinutes: number } | null;
    todayTasks: { items: TaskSummaryView[]; overdue: number; estimatedMinutesToday: number } | null;
    activePlan: { planId: string; title: string; itemsToday: PlanItemView[] } | null;
    weakTopics: TopicMasteryView[];
    nextExam: { examId: string; title: string; subject: string; startsAt: string | null } | null;
    lastExamScore: { attemptId: string; examTitle: string; score: number; maxScore: number; at: string } | null;
    rankEstimate: RankEstimateView | null;   // null when disabled or insufficient data
    weeklyTrend: { weekLabel: string; score: number; peerAverage: number }[];
    tutorQuickAsk: { suggestedPrompts: string[] };
    messagesUnread: number;
  };
  availability: Record<WidgetId, "ok" | "unavailable">;
  generatedAt: string;
};
```

`RankEstimateView`, `TopicMasteryView`, `PlanItemView` are shared DTOs. `availability` lets the UI show a retry on a single widget.

### `GET /dashboard/prefs` — S

```ts
type DashboardPrefs = { version: 1; widgets: { id: WidgetId; visible: boolean; order: number }[] };
```

Defaults are server-defined and stable. Unknown widget ids are ignored and dropped on write; missing ids are appended.

### `PUT /dashboard/prefs` — S

Body: `{ widgets: { id: WidgetId; visible: boolean; order: number }[] }` (max 20 items). Returns the normalized `DashboardPrefs`. Invalid ids → 400 `VALIDATION`.

## 2. Study sessions and stats

### `POST /study/sessions` — S

```ts
{
  subject: string;              // must be a known subject id
  topic?: string;               // max 120
  taskId?: string;              // must belong to the student
  startedAt: string;            // ISO
  endedAt?: string;             // required if durationMinutes absent
  durationMinutes?: number;     // 1..1440
  focusScore?: number;          // 1..5
  source?: "manual" | "timer" | "pomodoro";
  note?: string;                // max 500
}
```

Rules: either `endedAt` or `durationMinutes`; if both, they must agree within 1 minute. `endedAt > startedAt`. Overlapping sessions are allowed but the response includes a warning flag; the UI may surface it.

Response `StudySessionView`:

```ts
{ id, studentId, subject, topic, taskId, startedAt, endedAt, durationMinutes, focusScore, source, note, createdAt }
```

### `GET /study/sessions?from&to&subject&page&pageSize` — S

`from`/`to` are `YYYY-MM-DD` day keys in `Asia/Tehran`, inclusive; default last 14 days; max range 62 days (same cap as calendar). Returns paginated list plus `totalMinutes`.

### `PATCH /study/sessions/:id` — S

Partial update of the mutable fields; same validation as create. Only the owner.

### `DELETE /study/sessions/:id` — S · 204

### `GET /study/stats?range=week|month` — S

```ts
type StudyStats = {
  range: "week" | "month";
  from: string; to: string;
  totalMinutes: number;
  todayMinutes: number;
  targetMinutes: number | null;      // weekly target scaled to range
  streakDays: number;
  daily: { date: string; minutes: number }[];
  bySubject: { subject: string; minutes: number; share: number }[];
  byWeekday: { weekday: number; minutes: number }[];
};
```

Computed from sessions only; `streakDays` counts consecutive Tehran days with ≥1 minute, ending today or yesterday.

## 3. Study plans (agent)

### `POST /study/plans/generate` — S

```ts
{
  weekStart?: string;         // day key; default current Saturday
  dailyMinutes?: number;      // 30..480
  daysOff?: number[];         // 0..6, Saturday=0
  focusSubjects?: string[];
  preferences?: { examSoon?: boolean; includeReview?: boolean };
}
```

Response `StudyPlanView` with `status="draft"`, items, rationale, and `modelMeta`:

```ts
type StudyPlanView = {
  id: string; title: string; weekStart: string;
  status: "draft" | "active" | "archived";
  origin: "agent" | "manual";
  rationale: string | null;
  items: { id, day, subject, topic, title, durationMinutes, kind, taskId, sortOrder }[];
  modelMeta: { model: string; steps: number; tools: string[]; latencyMs: number } | null;
};
```

If the LLM is unavailable, the endpoint falls back to a rule-based draft and sets `modelMeta.model="rule-based"`; it never returns 5xx for a missing key. Validation limits: at most 3 items per day, total minutes per day ≤ capacity, no items on `daysOff`.

### `GET /study/plans?status=` — S

Newest first, paginated.

### `GET /study/plans/:id` — S

Owner only.

### `PATCH /study/plans/:id` — S

```ts
{ title?: string; items?: { id?: string; day: string; subject: string; topic?: string; title: string; durationMinutes: number; kind?: TaskKind; sortOrder?: number }[] }
```

Allowed only while `status="draft"`. Re-validates capacity constraints. Items with `id` update; without `id` create; omitted existing items are deleted.

### `POST /study/plans/:id/apply` — S

Creates one `Task` per item inside a transaction, sets `taskId`, changes status to `active`, archives any previously active plan for the same week. Idempotent: a second call on an active plan returns the same result without duplicating tasks.

### `DELETE /study/plans/:id` — S · 204

Draft/archived only; an active plan must be archived by applying a new one or via `PATCH status` (optional).

## 4. Exams

### Builder changes

`CreateExamDto` / `GenerateExamDto` gain:

```ts
access?: "owner" | "cohort" | "public";   // default owner
durationMinutes?: number | null;           // 5..300
```

`serializeExam` keeps its shape; add `access`, `durationMinutes`.

### `POST /exams/:id/attempts` — S

Access check: owner → `ownerStudentId`/parent; `cohort` → same grade and track as exam creator's target; `public` → any student. Exam must be `status="ready"` and have questions. If an `in_progress` attempt exists, return it with 200 instead of creating a new one; new attempt → 201.

Response (taker serializer, **no answer key**):

```ts
{
  id, examId, status, startedAt, durationSeconds,
  exam: { id, title, subject, topic, grade, durationMinutes, questionCount },
  questions: [{ id, sortOrder, points, type, difficulty, stem, choices: [{ key, text }] }],
  answers: [{ examQuestionId, selectedKey, essayText }],
  answersSavedAt: string | null
}
```

### `GET /exams/attempts/:attemptId` — S/P (owner)

Same shape. Only the owning student or linked parent.

### `PATCH /exams/attempts/:attemptId` — S

```ts
{ answers: { examQuestionId: string; selectedKey?: string | null; essayText?: string | null }[] }
```

Allowed while `in_progress`; max 100 answers; validate the exam question ids belong to the exam; `selectedKey` must be one of the choices. Rate limit 60/60s. Returns `{ answersSavedAt }`. Conflict after submit → 409 `ATTEMPT_SUBMITTED`.

### `POST /exams/attempts/:attemptId/submit` — S

- Idempotent: if already submitted/graded, return the stored result (200).
- Multiple-choice: correct when `selectedKey === correctKey` (and `correctKey` is not null); blank when no selection.
- Essay: `gradedAt=null`, `grader=null`; excluded from the auto score but included in `maxScore`.
- Computes `correctCount`, `wrongCount`, `blankCount`, `score`, `durationSeconds`, `submittedAt`.
- Returns `ExamResultView`:

```ts
{
  attemptId, examTitle, status: "submitted" | "graded",
  score, maxScore, percent, correctCount, wrongCount, blankCount,
  durationSeconds, submittedAt,
  questions: [{
    examQuestionId, sortOrder, stem, type, points,
    selectedKey, correctKey, essayText, isCorrect, awardedPoints, grader,
    explanation?: string | null
  }],
  topicBreakdown: [{ topic, correct, total, percent }]
}
```

`GET /exams/attempts/:attemptId/result` — S/P, same shape; 409 if not submitted.

### `GET /exams/:id/attempts` — T (creator/owner teacher)

Paginated participants list: student display name, status, score, submittedAt, durationSeconds. No answer content in the list.

### `GET /exams/:id/analysis` — T (creator)

```ts
{
  exam: { id, title, questionCount, attemptCount, averagePercent };
  scoreDistribution: { bucket: string; count: number }[];
  questions: [{
    examQuestionId, sortOrder, stem, type, points,
    answered, correct, blank, correctRate,
    choices: { key: string; count: number; isCorrect: boolean }[],
    misconception: string | null      // most-picked wrong choice label, null if none
  }[];
  topics: { topic: string; correctRate: number; answered: number }[];
  timeline: { date: string; attempts: number; averagePercent: number }[];
}
```

### `GET /exams/analytics?studentId&from&to` — S/P

Student-level exam analytics across attempts: score trend, subject averages, topic accuracy, time per question, completed count. Default last 90 days; max 365.

### Essay grading (optional, phase 7 or later)

`POST /exams/:id/essay-grades` — T: `{ attemptId, answers: [{ examQuestionId, awardedPoints, feedback? }] }`. Sets `grader="teacher"`, recomputes attempt totals, `status="graded"`. LLM suggestions, if enabled, are stored with `grader="llm"` and the UI labels them advisory.

## 5. Conversation history

| Method | Route | Notes |
|---|---|---|
| GET | `/conversations?q&page&pageSize&archived=false` | search over title and latest preview; default excludes archived |
| PATCH | `/conversations/:id` | `{ title?: string; archived?: boolean }`; title 2..120 |
| GET | `/conversations/:id/messages?before&limit` | optional; default current full thread |
| GET | `/conversations/:id/export?format=txt` | optional; returns `text/plain` attachment |

Search is case-insensitive and uses `ILIKE` with escaped `%`/`_`. Pagination is cursor-friendly (`before` = message createdAt/id) but may start as page-based.

## 6. Messaging

### `GET /messaging/threads` — S

```ts
{ items: [{ id, subject, lastMessageAt, unreadCount, preview, participants: [{ userId, role, displayName }] }] }
```

### `POST /messaging/threads` — S

Body `{ subject?: string }`. Idempotent demo behaviour: returns the existing support thread for the student if present, otherwise creates a thread with the student and the support account plus a welcome message. Response 201/200.

### `GET /messaging/threads/:id` — participant

Thread metadata + participants; 404 for non-participants (do not reveal existence).

### `GET /messaging/threads/:id/messages?before&limit` — participant

Newest-last within the page; page size default 30, max 50. Also updates nothing (read is explicit).

### `POST /messaging/threads/:id/messages` — participant

`{ content: string }`, trimmed, 1..2000, rate limit 20/60s. Response is the created message. Updates `lastMessageAt`.

Demo autoresponder (server, non-production flag): after a student message, on the next read/write request, if the last message is from the student and older than 4 seconds, insert one canned reply (max 3 auto replies per thread). Must be safe to call concurrently: use a transaction and re-check the last message.

### `POST /messaging/threads/:id/read` — participant

Sets `lastReadAt=now()`; returns `{ unreadCount: 0 }`.

### `POST /messaging/threads/:id/simulate-reply` — dev/test only

404 in production. Body `{ content?: string }`. Used by tests and demo tooling.

## 7. Reports and rank

### `GET /dashboard/student/estimate` — S

```ts
{
  enabled: boolean;
  official: false;
  disclaimer: string;
  traz: number; trazRange: [number, number];
  percentile: number; rank: number; rankRange: [number, number];
  cohortSize: number;
  confidence: "low" | "medium" | "high";
  sample: { attempts: number; questions: number; studyDays: number };
  factors: { id: string; weight: number; value: number }[];
  generatedAt: string;
}
```

When `RANK_ESTIMATION_ENABLED=false` or data is insufficient, `{ enabled: false, reason: "disabled" | "insufficient_data", required: {...} }`.

### `GET /reports/report-card/:studentId?from&to` — S/P

```ts
{
  student: { id, fullName, grade, track };
  period: { from, to, label };
  exams: [{ attemptId, title, subject, score, maxScore, percent, at }];
  subjects: [{ subject, averagePercent, attempts, trend }];
  study: { totalMinutes, dailyAverage, activeDays, targetMinutes };
  topics: { strong: [...], weak: [...] };
  rank: RankEstimateView | null;
  generatedAt: string;
}
```

Student self or verified parent. Default period: current academic term/90 days. PDF version at `/reports/report-card/:studentId/pdf` returns `application/pdf` with a Persian filename; reuse the weekly-report PDF font and RTL helper.

## 8. Knowledge admin

| Method | Route | Role |
|---|---|---|
| POST | `/knowledge/documents` (multipart `file`) | A |
| POST | `/knowledge/documents/text` | A |
| GET | `/knowledge/documents?subject&grade&status&page` | A |
| GET | `/knowledge/documents/:id` | A |
| POST | `/knowledge/documents/:id/reindex` | A |
| DELETE | `/knowledge/documents/:id` | A |
| POST | `/knowledge/search` | A |

Upload constraints: PDF (`application/pdf`) or plain text (`.txt`, `text/plain`), max 20 MiB, sniffed MIME must match. Text body:

```ts
{ title: string; subject: string; grade?: number; track?: string; content: string; sourceType?: KnowledgeSourceType; sourceId?: string }
```

`content` max 500k chars.

Search body: `{ query: string; subject?: string; grade?: number; topK?: number }` (topK 1..10). Response includes `score`, `documentId`, `title`, `page`, `content` (truncated to 800 chars) — admin-only.

## 9. Cross-cutting rules

- New DTOs use `class-validator`; query params use `@Type(() => Number)`; booleans accept `true/false/1`.
- Every controller gets an exception filter mapping domain codes to `{ statusCode, code, message }`.
- `assertStudent`, `assertParentOf`, `assertStaff` helpers live in the owning module; do not duplicate role checks in controllers.
- Add `@Throttle` only where the default is insufficient: tutor messages (existing), messaging send (20/60s), exam autosave (60/60s), knowledge upload (5/60s).
- Parent access always resolves through `ParentStudentLink` with `verifiedAt` not null. No direct `?studentId=` trust.
- Swagger examples use Persian text; identifiers stay English.
