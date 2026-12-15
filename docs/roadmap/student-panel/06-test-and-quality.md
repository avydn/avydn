# 06 — Test and quality plan

Follow existing patterns. No new test framework. Backend unit specs are co-located and run with `rootDir src`; e2e is the single file `backend/test/app.e2e-spec.ts`.

## 1. Per-phase test matrix

| Phase | Domain specs | Use-case specs | E2E | Frontend gates |
|---|---|---|---|---|
| 0 | prefs normalization | — | boot + migrate | lint/build |
| 1 | study stats, day boundaries | session CRUD, stats, desktop aggregate | create session → stats → desktop | lint/build |
| 2 | scoring, access policy | start/save/submit/result, analysis | build → attempt → submit → result → analysis | lint/build |
| 3 | chunking, prompt policy | ingest, search, agent loop, tools | upload text → chat answer with citation | lint/build |
| 4 | plan constraints | generate (fake LLM), apply transaction, fallback | generate → edit → apply → tasks | lint/build |
| 5 | unread/read math | thread create idempotent, send/read, autoresponder | thread → send → poll reply → read | lint/build |
| 6 | rank estimate, report aggregation | estimate, report card, PDF access | estimate with 3 attempts + report PDF | lint/build |
| 7 | title validation | list/search/rename/archive | search + rename + archive | lint/build |

## 2. Domain tests (must be pure)

- `study-session`: duration vs start/end agreement, min/max, overlap warning, Tehran day key.
- `study-stats`: empty range, DST-free Tehran days, streak ending today vs yesterday, subject shares sum to 100 (±rounding).
- `exam-scoring`: all correct, all wrong, blanks, essays excluded from auto score but included in max, decimal rounding, idempotent submit, one in-progress attempt.
- `exam-access`: owner/cohort/public, parent of owner allowed, unrelated parent 403, non-ready exam rejected.
- `chunking`: target size, overlap, page metadata, short document, no mid-word split, header/footer normalization.
- `plan-validation`: capacity cap, 3 items/day, days off, duration bounds, no duplicate days, empty curriculum.
- `rank-estimate`: insufficient data, cohort < 20, traz bounds, percentile monotonicity, benchmark interpolation, disabled flag.
- `report-card`: period filtering, subject averages, missing attempts, parent access.
- `conversation-title`: trim, min/max, Persian characters.

## 3. Use-case tests

Use in-memory repositories and fakes; inject `now` for time.

Required fakes:

```text
backend/src/modules/workspace/testing/in-memory-study-session.repository.ts
backend/src/modules/workspace/testing/in-memory-study-plan.repository.ts
backend/src/modules/exam/testing/in-memory-exam-attempt.repository.ts
backend/src/modules/knowledge/testing/in-memory-knowledge.repository.ts
backend/src/modules/knowledge/testing/fake-embedding.provider.ts
backend/src/modules/messaging/testing/in-memory-messaging.repository.ts
backend/src/modules/ai-tutor/testing/fake-llm.provider.ts (extend for tool scripts)
```

Assertions must cover authorization first: a non-owner student, an unrelated parent, and an unlinked staff user must all fail before touching data. Verify no writes happened after a failed authorization.

## 4. E2E scenarios (append to `backend/test/app.e2e-spec.ts`)

1. **Study**: student creates a session → stats reflects minutes → desktop widget includes it.
2. **Exam**: teacher/student creates a public exam → student starts → autosaves → submits → result hides key before submit and shows it after → creator analysis returns counts.
3. **RAG**: admin creates a text document (fake embedding) → status ready → student asks a question → assistant `metaJson.citations` contains the document; run again with `RAG_ENABLED=false` → no citations but a normal answer.
4. **Planner**: generate with fake LLM → draft respects capacity → apply creates exactly N tasks → second apply does not duplicate.
5. **Messaging**: thread creation is idempotent → send → simulated reply → read clears unread → non-participant gets 404.
6. **Rank/report**: seed benchmarks → submit 3 attempts → estimate has a range and confidence → report PDF returns `application/pdf` and a Persian filename.
7. **History**: rename/archive/search filters the list; archived excluded by default.

Keep tests independent and idempotent. Seed through APIs, not direct SQL, where practical.

## 5. Security tests

- Exam taker serializer never includes `correctKey`, `essayRubric`, `source`, `visibility`.
- `GET /exams/:id` for a student without access returns 404/403 without leaking title.
- Parent access requires a verified `ParentStudentLink`.
- Knowledge routes reject non-admin (403), and uploads reject MIME/size abuse.
- Messaging hides thread existence from non-participants.
- No `Authorization`, cookie, message body, answer text, or OCR text in logs — review Pino config and new logger calls.
- Rate limits return the existing `429 { code: "RATE_LIMIT" }` shape.

## 6. Manual QA checklist (before closing a phase)

- [ ] Mobile at 360px: no horizontal scroll, bottom nav has 5 tabs + more sheet.
- [ ] Dark and light themes.
- [ ] Keyboard-only flow for the new page.
- [ ] Reduced motion respected.
- [ ] Persian dates and numbers correct across month boundaries.
- [ ] Empty, loading, error, and retry states.
- [ ] Deep links work after refresh (App Router).
- [ ] Swagger shows all new endpoints with roles and examples.

## 7. Gates

```bash
# backend
cd backend
npm run lint:check
npm run test:ci
npm run build
npx prisma validate
npx prisma migrate status
npm run test:e2e -- --runInBand --forceExit

# frontend
cd frontend
npm run lint
npm run build

# compose (repo root)
docker compose -f docker-compose.yml config --quiet
docker compose -f docker-compose.dev.yml config --quiet
docker compose -f backend/docker-compose.yml config --quiet
```

CI parity: `ci.yml` jobs `backend`, `frontend`, `integration`, `docker` must all pass. Locally, run the closest equivalents above.

Known flake: frontend `npm run build` can fail with `TurbopackInternalError` from a stale `frontend/.next`; ask the human to remove that directory, then rebuild. Do not work around it by disabling checks.

## 8. Definition of Done (every phase)

- [ ] Feature flag exists and its production default is documented.
- [ ] Prisma migration applied on a clean DB and on a DB with existing rows.
- [ ] Every new endpoint has DTO validation, Swagger metadata, and an exception filter mapping.
- [ ] Unit specs cover domain rules + authorization + failure paths.
- [ ] E2E covers the primary flow and at least one denial path.
- [ ] No secrets or content in logs; no `any`; no non-null assertion without a guard.
- [ ] Frontend has loading/error/empty states and passes lint/build.
- [ ] Docs updated: `docs/technical-architecture.md` status table, `docs/architecture/codebase-map.md` module rows, this roadmap's phase checkboxes.
- [ ] `AGENTS.md` unchanged unless a new global command/env gotcha must be documented (then update it in the same PR).
- [ ] Rollback path stated in the PR description.

## 9. Code review checklist (Novis-specific)

- [ ] Module boundary respected: no cross-module repository imports.
- [ ] Facade method used instead of duplicating another module's logic.
- [ ] Curriculum changes synchronized between frontend and `ai-tutor/domain/subjects.ts`.
- [ ] Persian PDF font untouched; new PDFs import the same asset and survive `dist` copy.
- [ ] Timezone uses `Asia/Tehran` and existing calendar helpers.
- [ ] Error codes are stable strings, not raw provider messages.
- [ ] Pagination caps enforced server-side.
- [ ] No generated Prisma client edits.
- [ ] No new dependency without justification (prefer existing stack).

## 10. Observability for new features

- Structured logs: `{ module, action, entityId, ok, ms }`; never content.
- Counters to watch: agent tool failures, embedding failures, exam submit conflicts, messaging poll errors, desktop partial failures.
- No Sentry/metrics infra exists yet; do not add one in these phases. Log warnings with stable prefixes so future collection is easy.
