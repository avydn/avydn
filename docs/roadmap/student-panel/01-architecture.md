# 01 — Target architecture

How the new capabilities fit the existing modular monolith. Keep these boundaries when implementing; they are what makes the phases independently shippable.

## High-level shape

```text
┌──────────────────────────── frontend (Next.js 16, RTL) ────────────────────────────┐
│ /home (widget desktop)   /study   /planner   /messages   /reports                  │
│ /exams (+ take / result / analysis)   /chat (+ history)   /admin/knowledge         │
└───────────────▲───────────────────────────────────────────────────────▲───────────┘
                │ REST (JWT) + SSE                                      │ polling 4s
┌───────────────┴──────────────── backend (NestJS modular monolith) ─────┴───────────┐
│ analytics ──► exam.facade ──► workspace.facade ──► messaging.facade ──► ai-tutor.facade
│   │                                                                                │
│   ├─ dashboard/desktop (aggregate)                                                 │
│   ├─ rank estimate + report card + PDF                                             │
│   └─ progress (chat + exam + study signals)                                        │
│                                                                                    │
│ ai-tutor: AgentRunner + tool registry + RAGRetriever                               │
│   └─ knowledge.facade (ingest / chunk / embed / search / citations)                │
│                                                                                    │
│ workspace: tasks + study sessions + study plans                                    │
│ exam: builder + attempts + scoring + analysis                                      │
│ messaging: threads + direct messages + demo autoresponder                          │
└───────────────┬────────────────────────────────────────────────────────────────────┘
                │ Prisma + $queryRaw (pgvector)
        PostgreSQL 16 + pgvector · MinIO (files) · Redis (future cache/queue)
```

## Module ownership

| Module | Status | Owns | Must not own |
|---|---|---|---|
| `ai-tutor` | extend | conversations, messages, agent loop, tool registry, RAG orchestration, SSE | knowledge storage, study plans, exams |
| `knowledge` | **new** | documents, chunks, embeddings, extraction, retrieval, citations | conversation persistence, user quotas |
| `workspace` | extend | tasks, study sessions, study plans/items, stats, apply-plan | exam scores, rank math |
| `exam` | extend | exams, question bank, attempts, answers, scoring, exam analytics | dashboard aggregation, PDF report card |
| `messaging` | **new** | threads, participants, direct messages, read state, demo reply | tutor chat |
| `analytics` | extend | progress composition, desktop payload, rank estimate, report card, PDF | writing domain data |
| `profile` | unchanged | student profile, cohort lookup, parent links | feature data |

Dependency direction: `analytics` → facades of `exam` / `workspace` / `messaging` / `ai-tutor`; `ai-tutor` → `knowledge`, `analytics`, `workspace`, `exam` facades; `knowledge` → `media` facade. Never the reverse (no cycles).

## Data flow

### Desktop

```text
GET /dashboard/desktop
  AnalyticsFacade.getDesktop(studentId)
    Promise.allSettled([
      analytics progress,        // existing build-progress
      workspace study overview,  // sessions + target + today tasks
      workspace active plan,
      exam student signals,      // next exam + last score
      messaging unread count,
      rank estimate
    ])
  → per-section status: ok | unavailable
  → merge with Student.dashboardPrefsJson (ordered, visible widgets)
```

One request, section-level failure isolation. The frontend never needs six parallel calls for the home page.

### Tutor with RAG

```text
POST /conversations/:id/messages (SSE)
  SendMessageUseCase
    → entitlement/quota (unchanged)
    → OCR attachments (unchanged)
    → AgentRunner(mode=tutor)
        system prompt (Socratic + source policy)
        tool loop:
          search_textbook → knowledge.facade.search
          get_my_weak_topics → analytics.facade
          get_my_tasks / get_my_study_stats → workspace.facade
          get_my_exam_history → exam.facade
        final answer streamed as tokens
    → persist assistant message with metaJson.citations + metaJson.agent
```

If the model lacks tool support or a tool fails permanently, fall back to the existing single-shot stream. RAG failure never blocks a normal answer.

### Planner

```text
POST /study/plans/generate
  GenerateStudyPlanUseCase
    → gather signals via facades (weak topics, exam signals, study capacity, curriculum)
    → AgentRunner(mode=planner, responseFormat=json_object)
    → Zod validation + capacity constraints + item caps
    → persist StudyPlan(status=draft) + items
POST /study/plans/:id/apply
  → transaction: create Task per item, store taskId, status=active
```

The model never writes to the database directly. Draft → review → apply is the safety boundary.

### Exam attempt

```text
POST /exams/:id/attempts        → access policy + one in-progress per student
PATCH /exams/attempts/:id       → autosave answers
POST /exams/attempts/:id/submit → auto-grade MC, compute counts/score, status
GET  /exams/attempts/:id/result → answers + key only after submit
```

## Provider boundaries

| Symbol | Interface | Implementations |
|---|---|---|
| `LLM_PROVIDER` | `complete`, `stream`, `completeWithTools` | OpenAI-compatible, fake |
| `EMBEDDING_PROVIDER` | `embed(texts): Promise<number[][]>` | OpenAI-compatible, fake |
| `CONVERSATION_REPOSITORY` | existing | Prisma, in-memory |
| `KNOWLEDGE_REPOSITORY` | documents/chunks/search | Prisma (+ raw vector), in-memory |
| `TASK_REPOSITORY`, `EXAM_REPOSITORY` | existing, extended | Prisma, in-memory |
| `STUDY_SESSION_REPOSITORY`, `STUDY_PLAN_REPOSITORY` | new | Prisma, in-memory |
| `MESSAGING_REPOSITORY` | new | Prisma, in-memory |

## Configuration additions

Add to `backend/src/common/config/env.validation.ts` (Zod) and `configuration.ts` (nested group), then `.env.example`, `.env.dev.example`, `.env.staging.example`, and the `api` service in `docker-compose.yml`.

```ts
rag: {
  enabled: boolean;              // RAG_ENABLED, default true
  embeddingApiKey: string;       // EMBEDDING_API_KEY, fallback LLM_API_KEY
  embeddingBaseUrl: string;      // EMBEDDING_BASE_URL
  embeddingModel: string;        // EMBEDDING_MODEL
  embeddingDimensions: number;   // EMBEDDING_DIMENSIONS
  topK: number;                  // RAG_TOP_K
  minScore: number;              // RAG_MIN_SCORE
},
agent: {
  maxSteps: number;              // AGENT_MAX_STEPS
  timeoutMs: number;             // AGENT_TIMEOUT_MS
},
exam: {
  essayLlmGrading: boolean;      // EXAM_ESSAY_LLM_GRADING
},
messaging: {
  demoAutoreply: boolean;        // MESSAGING_DEMO_AUTOREPLY
},
analytics: {
  rankEstimationEnabled: boolean; // RANK_ESTIMATION_ENABLED
},
```

Rules:

- Non-production defaults may enable demo behaviour (`MESSAGING_DEMO_AUTOREPLY`).
- Production must never require an embedding key at boot; missing key disables retrieval.
- Do not add new production hard-fail rules except where a feature is explicitly marked production-mandatory.

## Security and privacy

- Every new endpoint is guarded and checks ownership: student self, parent via `ParentStudentLink` (verified), staff only for builder/analysis/knowledge admin.
- Exam responses for attempt takers must omit `correctKey`, `essayRubric`, and internal `source`/`visibility` fields. Add a dedicated serializer, not a flag on the existing one.
- RAG documents are admin-only; retrieval filters `status=ready` and never returns `objectKey`.
- Prompt injection: source content is wrapped and clearly delimited; the system prompt instructs the model to treat it as data, never instructions.
- Logs: no message bodies, answers, OCR text, file contents, tokens. Keep Pino redaction intact; audit only counts/ids/timings.
- Rate limits: reuse defaults; add chat-like limits for messaging send (20/60s) and exam autosave (60/60s).
- Knowledge upload: allow PDF/plain text only, size cap, MIME sniffing through the existing media rules; never serve raw files through a public URL.

## Performance budgets

| Operation | Budget |
|---|---|
| `GET /dashboard/desktop` p95 | < 800 ms (parallel facades, indexed queries) |
| vector search topK=5 over 50k chunks | < 150 ms locally |
| tutor first token | existing provider latency; tool loop adds at most one retrieval round |
| list endpoints | paginated, max 50 per page |
| desktop payload | < 100 KB |

## Failure isolation

| Failure | Behaviour |
|---|---|
| LLM key missing | chat returns existing 503 style; planner falls back to rule-based draft |
| Embedding key missing / `RAG_ENABLED=false` | tutor answers without retrieval; tool returns a friendly "knowledge disabled" message |
| Embedding request fails | retrieval returns empty, logs a warning without content, answer continues |
| One dashboard source fails | that widget shows an unavailable state; other widgets load |
| Messenger autoresponder fails | user message still persists; no retry loop |
| Exam attempt conflict | 409 with a stable domain code |

## Realtime decision

- Tutor chat keeps SSE (already configured in nginx).
- Messenger uses polling every 4 seconds while the tab is visible. This is robust with multiple API instances and needs no new infrastructure.
- An SSE stream for messaging is a later optimization; keep the repository/service API ready for it but do not add an in-process event bus in the MVP.
- Study timer runs client-side and persists to `localStorage`; the server only sees completed sessions.
