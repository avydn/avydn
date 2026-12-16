# Student Panel — Implementation Roadmap

Implementation-ready specification for the Novis student panel. This folder is the **build plan**; GitHub issues remain the work-order source of truth (`AGENTS.md`). Each phase file below is written so it can be copied into a GitHub issue with minimal editing.

- Audited: **2026-12-08** against `main`
- Scope: `student` role (plus read access for linked parents and staff-facing exam analysis where stated)
- Product decisions confirmed: widget-style desktop, messenger demo = student ↔ teacher/support, RAG source = textbooks **and** internal content
- No code changes are included here. Start implementation only from a phase file, after the issue exists.

## How to use this folder

1. Read `00-current-state.md` and `01-architecture.md` before touching code.
2. Pick the lowest-numbered phase whose dependencies are complete.
3. Create a GitHub issue from the phase file (`phases/phase-N-*.md`) — paste the goal, tasks, acceptance criteria.
4. Implement in the order listed inside the phase. Keep each task a reviewable commit where possible.
5. Run the gates in `06-test-and-quality.md` and tick the phase acceptance criteria.
6. Update `docs/technical-architecture.md` and `docs/architecture/codebase-map.md` when the phase adds modules/routes.

## Phase index and dependencies

| Phase | File | Delivers | Depends on | Est. |
|---|---|---|---|---|
| 0 | `phases/phase-0-foundations.md` | schema/config/navigation/widget shell | — | 3–4 d |
| 1 | `phases/phase-1-study-desktop.md` | study sessions + stats + widget desktop | 0 | 6–8 d |
| 2 | `phases/phase-2-exams-analytics.md` | exam attempts, scoring, analytics | 0 | 8–10 d |
| 3 | `phases/phase-3-rag-agent.md` | pgvector RAG + tool-calling agent | 0 | 10–14 d |
| 4 | `phases/phase-4-planner.md` | agent study planner (draft → apply) | 1, 2, 3 | 7–9 d |
| 5 | `phases/phase-5-messaging.md` | demo messenger + unread + autoresponder | 0 | 5–7 d |
| 6 | `phases/phase-6-rank-report-card.md` | rank/score estimate + report card + PDF | 1, 2 (4 preferred) | 6–8 d |
| 7 | `phases/phase-7-chat-history.md` | history search/rename/archive + polish | 0, 3 optional | 4–6 d |

```text
0 ─► 1 ─► 2 ─┬─► 4 ─► 6
      └──────┘   ▲
0 ─► 3 ──────────┘
0 ─► 5   (independent)
0 ─► 7   (independent; 3 adds citations)
```

**Minimum value path:** 0 → 1 → 2. **Product differentiators:** 3 → 4 → 6.

## Feature → phase map

| Requested capability | Primary phase | Supporting phases |
|---|---|---|
| 1. Operational widget desktop | 1 | 0, 4, 6 |
| 2. Agent tutor with RAG | 3 | 0, 4 |
| 3. Exam builder + grades/exam analytics | 2 | 0, 6 |
| 4. Conversation history | 7 | 0, 3 |
| 5. Demo messenger | 5 | 0 |
| 6. Agent-driven study planning | 4 | 1, 2, 3 |
| 7. Study-hours logging | 1 | 4, 6 |
| 8. Rank/score estimate + report card | 6 | 2, 1 |

## Ground rules (non-negotiable)

- Modular monolith + Facade. New modules never read another module's repository directly.
- Use Case + repository interface + in-memory test double, matching existing modules.
- Domain logic stays framework-free and gets unit specs.
- Providers live behind Symbols (`LLM_PROVIDER`, `EMBEDDING_PROVIDER`, …) so tests use fakes.
- No chat text, exam answers, uploads, tokens, or PII in logs/error reporting.
- Additive migrations and additive API fields only; existing clients keep working.
- Persian RTL UI, Jalali dates, `Asia/Tehran` day boundaries.
- Feature flags default to the safe production behaviour.

## Environment flags introduced

| Flag | Default | Purpose |
|---|---|---|
| `RAG_ENABLED` | `true` | turn retrieval on/off without touching code |
| `EMBEDDING_API_KEY` | `""` (falls back to `LLM_API_KEY`) | embedding provider auth |
| `EMBEDDING_BASE_URL` | `https://api.openai.com/v1` | OpenAI-compatible embeddings endpoint |
| `EMBEDDING_MODEL` | `text-embedding-3-small` | embedding model id |
| `EMBEDDING_DIMENSIONS` | `1536` | must match the pgvector column |
| `RAG_TOP_K` | `5` | retrieved chunks per query |
| `RAG_MIN_SCORE` | `0.2` | cosine-similarity floor |
| `AGENT_MAX_STEPS` | `4` | tool-call loop cap |
| `AGENT_TIMEOUT_MS` | `30000` | total agent budget |
| `EXAM_ESSAY_LLM_GRADING` | `false` | LLM essay grading (advisory only) |
| `MESSAGING_DEMO_AUTOREPLY` | `true` outside production | demo bot replies |
| `RANK_ESTIMATION_ENABLED` | `true` | show estimate; `false` hides it |

Production hard-fail rules from `env.validation.ts` are unchanged. Empty embedding keys must degrade gracefully, never crash boot.

## Verification gates (summary)

```bash
# backend/
npm run lint:check
npm run test:ci
npm run build
npx prisma validate && npx prisma migrate status
npm run test:e2e -- --runInBand --forceExit

# frontend/
npm run lint
npm run build

# root
docker compose -f docker-compose.yml config --quiet
docker compose -f docker-compose.dev.yml config --quiet
docker compose -f backend/docker-compose.yml config --quiet
```

## Document map

| File | Contents |
|---|---|
| `00-current-state.md` | evidence-backed audit and gap matrix |
| `01-architecture.md` | target architecture, modules, flags, security |
| `02-data-model.md` | Prisma additions, migrations, seeds |
| `03-api-contracts.md` | endpoints, DTOs, errors, rate limits |
| `04-ai-agent-rag.md` | LLM tool-calling, AgentRunner, RAG pipeline |
| `05-frontend-ux.md` | routes, navigation, components, states |
| `06-test-and-quality.md` | test matrix, gates, DoD, review checklist |
| `07-risks-decisions.md` | risk register and open product decisions |
| `phases/` | one implementation checklist per phase |

## Local vs server

Audit and all implementation steps run on the local checkout. Deploys, remote migrations, and staging health checks happen only after `sh ops/staging/env-detect.sh` reports `NOVIS_WHERE=server`, following `novis-staging` (backup-first, `main` only, CI green, public-URL health). This roadmap never authorizes a production deploy.
