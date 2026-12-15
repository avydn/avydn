# 07 — Risks, decisions, rollout

## 1. Risk register

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R1 | Rank estimate is treated as official | High | High | Always label غیررسمی, show range/confidence, minimum data gate, no promises in copy |
| R2 | No verified Konkoor/traz dataset | High | High | `RankBenchmark` is swappable; seed is `illustrative`; product must supply data before marketing the feature |
| R3 | Copyright of textbook PDFs | Medium | High | Only ingest licensed/user-provided content; seed short original samples; admin upload is responsibility of the operator |
| R4 | Embedding cost/latency | Medium | Medium | batch 50, content hash dedupe, topK 5, no re-embed on unchanged content, future cache |
| R5 | Embedding dimension change breaks search | Medium | High | config validation, `failed` status on mismatch, reindex endpoint, documented migration |
| R6 | Prompt injection from documents | Medium | Medium | delimited context, explicit system rule, tool-only retrieval, no raw HTML |
| R7 | LLM essay grading is unfair | Medium | High | off by default, advisory label, manual final grade, store grader |
| R8 | Exam cheating/timer bypass | High | Medium | MVP is practice-only; label it; no proctoring claims |
| R9 | Concurrent exam autosave overwrites | Medium | Medium | unique `(attempt, question)`, last-write-wins per answer, submit idempotent |
| R10 | PGvector migration fails on managed Postgres | Low | High | verify `CREATE EXTENSION` permission before deploy; provide a no-extension fallback (RAG disabled) |
| R11 | Multi-instance demo autoresponder duplicates | Medium | Low | transaction + last-message check; max 3 replies; DB-based polling |
| R12 | Agent loops or times out | Medium | Medium | max steps, deadline, fallback answer, per-tool timeout |
| R13 | Mobile nav overflow | High | Medium | phase 0 redesign (5 tabs + sheet) before adding routes |
| R14 | Curriculum drift frontend/backend | Medium | Medium | single checklist item in review; optional sync test later |
| R15 | Desktop aggregate becomes slow | Medium | High | parallel facades, indexes, per-section timeout, p95 budget |
| R16 | Scope creep into notifications/SMS/push | Medium | Medium | explicitly out of scope; no new infra |
| R17 | Parent data leak | Low | High | verified link check in every parent path; tests for denial |
| R18 | Migration ordering blocks deploy | Low | High | small migrations per phase, backup-first staging, restore instead of editing history |

## 2. Product decisions needed

| # | Decision | Needed before | Recommended default |
|---|---|---|---|
| D1 | Authoritative traz/rank dataset | phase 6 public launch | keep illustrative seed + non-official label until data exists |
| D2 | Are exams assigned to students, or is `access=cohort/public` enough? | phase 2 | access flag only for MVP |
| D3 | Is messaging live in production or demo-only? | phase 5 | UI live, autoresponder off, no notifications |
| D4 | Do RAG tool calls consume the daily AI quota? | phase 3 | yes — one user message = one quota unit |
| D5 | Essay grading owner (teacher/parent/LLM) | phase 2/6 | auto-grade MC only; essay manual, LLM advisory off |
| D6 | Report card period (term vs rolling 90 days) | phase 6 | rolling 90 days with a term label option |
| D7 | Should the planner create tasks directly? | phase 4 | never; draft → user applies |
| D8 | Add drag-and-drop for widgets? | phase 1/7 | no dependency in MVP; reorder buttons only |
| D9 | Store study target on student or in prefs JSON? | phase 1 | dedicated column `weeklyStudyTargetMinutes` |
| D10 | Knowledge admin role: platform_admin only or teachers too? | phase 3 | platform_admin only initially |

Record the answer in the phase issue before implementation.

## 3. Rollout strategy

### Phase 0

- Additive schema + config. Deploy is safe with no behaviour change.
- Run `migrate deploy` on staging after a fresh backup, then verify `/health` and `/ready` through the public domain.

### Phase 1 (study/desktop)

- Ship behind no flag (read/write user data) but keep the old dashboard reachable if the aggregate fails.
- Watch `dashboard/desktop` latency; if p95 regresses, disable expensive widgets via prefs defaults rather than hotfixing.

### Phase 2 (exams)

- Existing exams default to `access=owner`; no student sees another user's exam.
- Publish one practice exam in staging, complete the flow, verify the answer key is absent before submit.

### Phase 3 (RAG)

- `RAG_ENABLED=false` by default in the first staging deploy; ingest one sample document; enable, verify citations; then leave on.
- If embedding provider is unavailable, chat must still work — test explicitly.

### Phase 4 (planner)

- Merge with the rule-based fallback first; enable agent path after fake/real LLM checks.
- No automatic Task creation; only explicit apply.

### Phase 5 (messaging)

- `MESSAGING_DEMO_AUTOREPLY` true only outside production.
- No push/SMS/email notifications in this phase.

### Phase 6 (rank/report)

- `RANK_ESTIMATION_ENABLED=true` but UI copy is non-official.
- If the benchmark seed is absent, endpoint returns `enabled:false, reason:"insufficient_data"` rather than fabricated ranks.

### Phase 7 (history)

- Purely additive; no data migration beyond `archivedAt`.

## 4. Staging and production gates

From a **local** checkout (the default): prepare code, migrations, and the exact handoff commands. Do not deploy, SSH, or run remote migrations.

From the **server** checkout (`NOVIS_WHERE=server`):

1. `NOVIS_ENV` must be announced (staging vs production).
2. Staging: clean tree on `main`, CI green, `sh ops/postgres/backup.sh`, `docker compose ... up -d --build` via `ops/staging/deploy.sh`, then public-URL health.
3. Production: identical order **plus** explicit human `CONFIRM_PROD=yes` for every mutating step. Never automatic.
4. Verify: `/health`, `/ready`, login, one read endpoint, new endpoint smoke test.

Never print `.env.staging`; redact with `sed 's/=.*/=<redacted>/'` if inspection is unavoidable.

## 5. Monitoring and success metrics

| Metric | Target | Source |
|---|---|---|
| Study sessions created / week | growing week over week | DB count |
| Planner drafts applied | > 40% of drafts | DB |
| Exam attempts completed | > 60% of started | DB |
| RAG citation rate | > 50% of textbook questions | assistant meta |
| Agent fallback rate | < 10% | logs counters |
| Desktop p95 | < 800 ms | logs |
| Message delivery (demo) | > 99% of sends persisted | DB |
| Report downloads | measured | logs |

No new analytics infrastructure; derive from logs/DB until a proper metrics stack exists.

## 6. Explicitly out of scope

- Teacher lesson plans, schools/classrooms, SMS/push notifications, microservices.
- Real payment changes, subscription logic changes.
- Official proctoring, anti-cheat guarantees, timed high-stakes exams.
- Real-time messenger via WebSocket in this roadmap.
- Cross-device sync of an in-progress study timer.
- Shared type package between frontend/backend.
- Sentry/Prometheus/OTel.
- Recreating deleted manual-verification GitHub issues.

## 7. Dependency and version notes

- Node backend ≥ 22.12; frontend ≥ 20.9; keep `package-lock.json` per package.
- New backend dependency candidates: `unpdf` for PDF text extraction (pure JS). Avoid native modules. Add only when phase 3 starts, with a lockfile update.
- Frontend: no new dependency required for phases 0–7 (optional `@dnd-kit` later).
- pgvector image already present; no compose image change needed. Only the extension inside the database.

## 8. Rollback playbook

| Trigger | Action |
|---|---|
| Migration fails | stop deploy; do not edit history; restore pre-deploy backup on staging |
| New endpoint 5xx under load | disable feature flag; revert the PR if needed |
| Desktop slow | disable heavy widget defaults; keep the page usable |
| RAG bad answers | `RAG_ENABLED=false`; chat continues |
| Planner bad output | force rule-based fallback (env/flag) |
| Autoresponder misbehaves | `MESSAGING_DEMO_AUTOREPLY=false` |
| Rank estimate questioned | `RANK_ESTIMATION_ENABLED=false`; UI hides the card |

Every phase PR must state its own rollback flag and data impact.
