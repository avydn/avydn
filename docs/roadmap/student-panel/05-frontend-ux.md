# 05 — Frontend UX and component plan

Next.js 16 App Router, RTL Persian, Tailwind 4, Framer Motion, Lucide, Zustand. Match existing patterns: thin `app/**/page.tsx` server component → `AuthGuard` → `AppShell` → client `*Workspace`.

## 1. Routes

| Route | Auth | Component | Phase |
|---|---|---|---|
| `/home` | auth + profile | `StudentDesktop` (replaces student branch of `HomeDashboard`) | 1 |
| `/study` | auth + profile | `StudyWorkspace` | 1 |
| `/planner` | auth + profile | `PlannerWorkspace` | 4 |
| `/messages` | auth + profile | `MessagingWorkspace` | 5 |
| `/reports` | auth + profile | `ReportsWorkspace` (student/parent) | 6 |
| `/exams/[id]/take` | auth + profile | `ExamTakeWorkspace` | 2 |
| `/exams/attempts/[attemptId]/result` | auth + profile | `ExamResultWorkspace` | 2 |
| `/exams/analysis` | auth + profile | `ExamAnalyticsWorkspace` (staff/creator) | 2 |
| `/chat/history` | auth + profile | `ChatHistoryWorkspace` | 7 |
| `/admin/knowledge` | platform_admin | `KnowledgeAdminWorkspace` | 3 |

Keep `/home` for parents unchanged (`ParentHome`). Staff home unchanged except optional links.

## 2. Navigation

`frontend/src/components/app/AppShell.tsx` changes:

**Desktop sidebar (student):**

1. خانه `/home`
2. معلم هوشمند `/chat`
3. برنامه‌ریزی `/planner`
4. مطالعه `/study`
5. آزمون‌ها `/exams`
6. پیام‌ها `/messages` (badge)
7. کارنامه `/reports`
8. اشتراک `/billing`
9. پروفایل `/profile`

**Mobile bottom bar:** exactly 5 tabs — خانه، معلم، برنامه، مطالعه، آزمون — plus a «بیشتر» button that opens a bottom sheet with پیام‌ها (badge)، کارنامه، اشتراک، پروفایل، خروج. This fixes the current overflow where all items render.

**Platform admin:** add «دانشنامه» `/admin/knowledge`.
**Teacher:** keep آزمون‌ساز/بانک سوال; add تحلیل under exams.

Also update `titles` for all new paths so the header does not fall back to "Novis". Badge count comes from `dashboard/desktop` or a lightweight poll; hide when zero.

## 3. Home desktop

Files:

```text
frontend/src/components/desktop/StudentDesktop.tsx
frontend/src/components/desktop/WidgetGrid.tsx
frontend/src/components/desktop/WidgetShell.tsx
frontend/src/components/desktop/CustomizeDrawer.tsx
frontend/src/components/desktop/widgets/GreetingWidget.tsx
frontend/src/components/desktop/widgets/StudyTodayWidget.tsx
frontend/src/components/desktop/widgets/TodayTasksWidget.tsx
frontend/src/components/desktop/widgets/ActivePlanWidget.tsx
frontend/src/components/desktop/widgets/WeakTopicsWidget.tsx
frontend/src/components/desktop/widgets/NextExamWidget.tsx
frontend/src/components/desktop/widgets/LastExamScoreWidget.tsx
frontend/src/components/desktop/widgets/RankEstimateWidget.tsx
frontend/src/components/desktop/widgets/WeeklyTrendWidget.tsx
frontend/src/components/desktop/widgets/TutorQuickAskWidget.tsx
frontend/src/components/desktop/widgets/MessagesUnreadWidget.tsx
frontend/src/lib/api/desktop.ts
frontend/src/lib/desktop/types.ts
```

Behavior:

- `StudentDesktop` fetches `GET /dashboard/desktop` once; stores data in state; renders widgets in prefs order, skipping `visible=false`.
- `WidgetShell` receives `title`, `href`, `status`, `delay`, children; renders skeleton/error/empty consistently; one widget failing never blanks the page.
- Grid: CSS grid, responsive spans. Suggested desktop layout:

```text
greeting (span 4) | studyToday (2) | messagesUnread (2) | tutorQuickAsk (4)
todayTasks (4)    | activePlan (4) | weakTopics (4)
weeklyTrend (6)   | nextExam (3)   | lastExamScore (3)
rankEstimate (4)  | (future space)
```

- Customize drawer: checkboxes + up/down buttons; optimistic update; `PUT /dashboard/prefs`; reset-to-default action. No drag-and-drop dependency in MVP.
- Widget links: studyToday → `/study`; todayTasks → `/tasks`; activePlan → `/planner`; nextExam → `/exams/[id]`; lastExamScore → result; rank → `/reports`; weakTopics → `/chat?subject=&prompt=`; messages → `/messages`.
- Reuse `TodayTasksCard` internals or wrap it; do not duplicate task fetching once the aggregate payload contains today tasks. Prefer a presentational variant fed by props.
- Reuse `LineChart` / `RadarChart` from `components/dashboard/charts.tsx`.
- Legacy `StudentDashboard` can stay as a fallback until phase 7 removes it; avoid dead code longer than one phase.

States:

- Loading: `DashboardSkeleton` style, per-widget skeleton.
- Error: `availability[widget]="unavailable"` → inline retry + link.
- Empty: e.g. no exams yet → CTA to `/exams`; no study → CTA to start timer.

## 4. Study page

```text
frontend/src/app/study/page.tsx
frontend/src/components/study/StudyWorkspace.tsx
frontend/src/components/study/StudyTimer.tsx
frontend/src/components/study/SessionForm.tsx
frontend/src/components/study/StudyStats.tsx
frontend/src/components/study/SessionList.tsx
frontend/src/stores/study-timer-store.ts
frontend/src/lib/api/study.ts
frontend/src/lib/study/types.ts
```

- Timer: start/pause/stop; elapsed derived from a persisted `startedAt`; on stop, prefills `SessionForm` with duration and source `timer`; never auto-saves without confirmation.
- Manual form: subject select (curriculum), topic, Jalali date (`ShamsiDateField`), start/end or duration, focus 1–5, optional task select, note.
- Stats: today/this week/target/streak cards; 7/30-day bar chart; subject breakdown; use existing chart primitives or simple divs (no new chart dependency).
- List: grouped by day, edit/delete, pagination. Empty state with a one-click "شروع مطالعه".
- Target editing: small dialog writing `weeklyStudyTargetMinutes` via a profile/prefs endpoint (add `PATCH /profile/study-target` or fold into `PUT /dashboard/prefs`; document the choice in the phase PR).
- Timezone: send ISO timestamps; display with `Intl` fa-IR + `Asia/Tehran`; day keys via existing jalali helpers.

## 5. Planner page

```text
frontend/src/app/planner/page.tsx
frontend/src/components/planner/PlannerWorkspace.tsx
frontend/src/components/planner/PlanForm.tsx
frontend/src/components/planner/PlanDraftTable.tsx
frontend/src/components/planner/PlanStatus.tsx
frontend/src/lib/api/planner.ts
frontend/src/lib/planner/types.ts
```

- Form: week start (default current Saturday), daily capacity, days off chips, focus subjects, "exam soon" toggle.
- Generate: button with step indicator (تحلیل نقاط ضعف → بررسی ظرفیت → چیدن برنامه). While running, disable the form; show cancel (client abort).
- Draft table: rows grouped by day; inline edit duration/title/subject; add/remove item; live total minutes per day with over-capacity warning (block apply until valid).
- Apply: confirmation dialog listing the number of tasks → `POST apply` → success toast + link to `/tasks` and `/home`.
- Existing plans list with status chips; open/delete; active plan highlighted.
- Error: LLM unavailable → banner "برنامه پیشنهادی ساخته نشد؛ برنامه پایه ساخته شد" when fallback is used.
- Explainability: collapsed "چرا این برنامه؟" showing rationale and factors; never show raw model output.

## 6. Exam pages

```text
frontend/src/app/exams/page.tsx (existing, extend tabs)
frontend/src/app/exams/[id]/take/page.tsx
frontend/src/app/exams/attempts/[attemptId]/result/page.tsx
frontend/src/components/exams/ExamTakeWorkspace.tsx
frontend/src/components/exams/ExamResultWorkspace.tsx
frontend/src/components/exams/ExamAnalyticsWorkspace.tsx
frontend/src/components/exams/ExamTabs.tsx
frontend/src/lib/api/exams.ts (extend)
frontend/src/lib/exams/types.ts (extend)
```

### Tabs on `/exams`

- «آزمون‌های من»: existing list + status + start button when allowed.
- «شرکت در آزمون»: public/cohort ready exams; filter by subject/grade; card shows question count, duration.
- «تحلیل»: link to analytics and recent results.

### Take workspace

- One question per view on mobile; all questions with a sticky navigator on desktop.
- Show timer only when `durationMinutes` is set; warn at 5 minutes; auto-submit on zero (with confirmation once).
- Autosave debounced 1.5–2s per change; show "ذخیره شد" indicator; retry on failure with a toast.
- Never render `correctKey`; choices have stable keys; essay uses a textarea with character count.
- Navigation guard on unload/back while `in_progress` (`beforeunload` + in-app confirm).
- Submit: confirm dialog with unanswered count; result redirect.

### Result workspace

- Score ring, correct/wrong/blank, duration.
- Per-question review with key and explanation after submit; essay shows "در انتظار تصحیح".
- Topic breakdown and CTA "تمرین با معلم" → `/chat?subject=&prompt=` for weak topics.
- Download PDF (single attempt) if implemented.

### Analytics workspace

- Student: score trend, subject averages, topic accuracy, time.
- Teacher/creator: attempt count, distribution, per-question table, distractor counts, hardest questions.
- Empty states when no attempts.

## 7. Messaging

```text
frontend/src/app/messages/page.tsx
frontend/src/components/messaging/MessagingWorkspace.tsx
frontend/src/components/messaging/ThreadList.tsx
frontend/src/components/messaging/MessagePane.tsx
frontend/src/components/messaging/MessageComposer.tsx
frontend/src/lib/api/messaging.ts
frontend/src/lib/messaging/types.ts
```

- Two-pane desktop, single-pane mobile with back.
- Poll `GET messages` every 4s only when `document.visibilityState === "visible"` and the pane is open; stop on unmount.
- Optimistic send with temporary id, replaced by server message; error state with retry.
- Read marker debounced 800ms after viewing.
- Unread badge in AppShell/mobile tab; clear on open.
- Demo: welcome message from support; autoresponder reply appears on a poll; label the thread "پشتیبانی (دمو)" so it is honest.
- No attachments in MVP; keep composer ready for later.

## 8. Reports page

```text
frontend/src/app/reports/page.tsx
frontend/src/components/reports/ReportsWorkspace.tsx
frontend/src/components/reports/RankEstimateCard.tsx
frontend/src/components/reports/ReportCardTable.tsx
frontend/src/components/reports/ReportPdfButton.tsx
frontend/src/lib/api/reports.ts
frontend/src/lib/reports/types.ts
```

- Student: own data. Parent: child selector using existing `fetchMyChildren` pattern; read-only.
- Rank card: traz, rank range, percentile, confidence chip, factor breakdown, prominent disclaimer "غیررسمی و تخمینی".
- Disabled/low-data: explain what is needed ("حداقل ۳ آزمون و ۵ روز مطالعه") with links to exams/study.
- Report table: exams, subject averages, trend, study totals; PDF download using the existing blob-download helper pattern.
- Period picker: current term / 30 / 90 days.

## 9. Chat and history

- `ChatSidebar`: search input (debounced 300ms), pagination ("بیشتر"), per-item menu (rename, archive, delete), unread-free.
- `ChatWorkspace`: render citations under assistant messages from `metaJson.citations` if present; show a small "منبع: ..." expandable list.
- SSE handling: accept new `tool` event (show a transient status line) and `citations` event; ignore unknown events.
- `/chat/history`: full-page list with subject/date filters, search, continue, rename, archive, delete; infinite or page-based.
- Export: optional txt in phase 7.

## 10. Shared frontend infrastructure

```text
frontend/src/lib/api/desktop.ts
frontend/src/lib/api/study.ts
frontend/src/lib/api/planner.ts
frontend/src/lib/api/messaging.ts
frontend/src/lib/api/reports.ts
frontend/src/lib/api/knowledge.ts
frontend/src/lib/{desktop,study,planner,messaging,reports,knowledge}/types.ts
```

Conventions:

- Follow `lib/api/dashboard.ts`: typed `XError` class, `requireSession`, `toXError` mapping `getApiErrorCode`/`getApiErrorMessage`.
- No `any`; mirror backend DTOs manually (no shared types package in this repo).
- Date/currency helpers from `lib/calendar/jalali.ts` and `toFaDigits`.
- Use existing `DashboardPage`, `DashboardPanel`, `PanelHeader`, `StatCard`, `ScoreRing` where they fit; extract shared pieces instead of copying.

## 11. Accessibility, RTL, responsive

- Keyboard: all interactive elements reachable; visible focus rings; modals trap focus and close on Escape.
- `aria-current` on nav, `aria-pressed` on toggles, `role="alert"` for errors.
- Numbers in Persian where user-facing; `dir="ltr"` for scores/ids when needed.
- Charts need text alternatives (summary sentence) and must not rely on color alone.
- Minimum touch target 44px; bottom sheet scrollable; no horizontal overflow at 360px.
- Respect `useReducedMotion` for animations (existing pattern).
- Loading, error, and empty states for every data surface; no blank screens.

## 12. Performance and UX budget

- Home: one request; skeletons above the fold; no layout shift when data arrives.
- Lists: paginate at 20; virtualize only if a list exceeds 200 rows (not needed in MVP).
- Images: none new; avatars are initials.
- Bundle: no new heavy dependency for MVP; drag-and-drop is optional later (`@dnd-kit`).
- Polling: pause when hidden; exponential backoff after repeated failures (max 30s).

## 13. Copy and tone

- Persian, informal-but-clear for students; avoid jargon.
- Exam/rank disclaimers must be explicit, not buried.
- Agent/planner copy always says "پیشنهادی" and keeps the human in control.
- Empty states always include the next action, not just "داده‌ای نیست".
