# Phase 3 — RAG knowledge base and agent tutor

- **Status:** done
- **Goal:** a tool-using tutor grounded in textbooks and internal content, with citations, plus an admin ingestion workflow.
- **Depends on:** phase 0
- **Estimate:** 10–14 days
- **Feature mapping:** capability 2 (agent tutor + RAG)

## Preconditions

- [ ] Phase 0 merged; `RAG_*`/`EMBEDDING_*`/`AGENT_*` flags exist
- [ ] pgvector migration is part of phase 0 schema (extension + HNSW index)
- [ ] An embedding key available for manual verification (optional; fakes cover tests)

## Tasks

### 1. Knowledge module skeleton

- [ ] Create `backend/src/modules/knowledge/` with module, controller, exception filter, facade, DTOs.
- [ ] Register in `app.module.ts`; no dependency cycle (knowledge may use media facade only).

Files: `knowledge.module.ts`, `knowledge.controller.ts`, `knowledge.exception-filter.ts`, `application/knowledge.facade.ts`, `domain/knowledge.errors.ts`.

### 2. Embedding provider

- [ ] `infrastructure/embedding/embedding.provider.ts` (Symbol + interface + dimensions).
- [ ] `openai-compatible.embedding.ts` (batch 50, timeout, retry once on 429/5xx, dimension check, no text logging).
- [ ] `fake-embedding.provider.ts` deterministic for tests.
- [ ] Wire provider in the module; missing key must not crash boot.
- [ ] Specs: batching, dimension mismatch, provider error mapping, fake determinism.

### 3. Ingestion

- [ ] Add `unpdf` (or chosen pure-JS extractor) dependency; lockfile update. Justify in the PR.
- [ ] `domain/chunking.ts` + spec (size, overlap, pages, short docs, header/footer normalization).
- [ ] `infrastructure/extract/pdf-text-extractor.ts` and text extractor.
- [ ] `ingest-document.use-case.ts`: hash idempotency, status transitions, partial cleanup, batch embedding.
- [ ] `list/delete/reindex` use cases.
- [ ] Controller routes (admin only) from `03-api-contracts.md`.
- [ ] In-process execution with safe error messages; document the future queue move.

### 4. Retrieval

- [ ] `knowledge.repository.ts` interface: `insertChunks`, `search`, `delete`, `getDocument`.
- [ ] Prisma implementation with `$queryRaw` parameterized cosine search; filter status/subject/grade/min score/topK.
- [ ] In-memory double for unit tests (cosine over arrays).
- [ ] `search-knowledge.use-case.ts` + citation mapping + context assembly (max ~2500 chars).
- [ ] Specs: filters, threshold, topK cap, disabled state, empty results.

### 5. Agent runner and tools

- [ ] Extend `llm.provider.ts` + OpenAI-compatible adapter + `FakeLlmProvider` (`completeWithTools`).
- [ ] `application/agent/agent-runner.ts` per `04-ai-agent-rag.md` (max steps, deadline, allowlist, Zod, tool errors, provider fallback).
- [ ] Tool registry + `search_textbook` + student tools (`get_my_weak_topics`, `get_my_tasks`, `get_my_study_stats`, `get_my_exam_history`).
- [ ] Prompt policy additions for sources and injection resistance.
- [ ] Persist `metaJson.citations` and `metaJson.agent`.
- [ ] Integrate into `send-message.use-case.ts`; on any agent failure, fall back to the existing single-shot stream.
- [ ] SSE additive events `tool` and `citations`; keep existing `token`/`done`/`error`.
- [ ] Specs: no-tools, tool-then-answer, invalid args, unknown tool, max steps, timeout, provider without tools.

### 6. Admin UI

- [ ] `/admin/knowledge` page + workspace: upload PDF/txt, paste text, list/status, reindex/delete, search tester.
- [ ] Nav link for platform_admin.
- [ ] Loading/error/empty states; Persian labels; no raw keys.
- [ ] Seed 2–3 short original sample texts in non-production (no copyrighted content).

### 7. Chat UI citations

- [ ] Extend `lib/chat/types.ts` and `ChatThread` to render citations from `metaJson` if present.
- [ ] Show a transient tool status for `tool` events; ignore unknown events.
- [ ] Keep messages without citations unchanged.

### 8. E2E

- [ ] Admin creates text doc → ready (poll with fake embedding) → student asks → assistant citations contain the doc.
- [ ] `RAG_ENABLED=false` → normal answer without citations.
- [ ] Non-admin knowledge access denied.
- [ ] Agent with a tool-calling fake produces an answer and does not leak tool args in logs.

## Acceptance criteria

- [ ] Documents ingest, chunk, embed, and become searchable; reindex works.
- [ ] Tutor answers with citations when relevant; falls back to a normal answer when retrieval is off/fails.
- [ ] No user/document content in logs; no secrets in errors.
- [ ] Admin routes are platform-admin only; uploads enforce type/size.
- [ ] Prompt-injection guard is covered by a spec.
- [ ] Gates green.

## Out of scope

- Rerankers, hybrid search, Redis cache, BullMQ worker.
- Teacher-owned collections.
- OCR for PDFs (text extraction only; OCR stays in tutor attachments).

## Verification

```bash
cd backend && npm run lint:check && npm run test:ci && npm run build
npm run test:e2e -- --runInBand --forceExit
cd ../frontend && npm run lint && npm run build
```

## Suggested PRs

1. `feat(knowledge): module, embedding provider, ingestion and retrieval`
2. `feat(ai): tool-calling provider and agent runner`
3. `feat(ai): grounded tutor with citations and admin knowledge UI`

## Progress log (2026-12-09/10) — done

- Knowledge module: chunking, file rules, PDF/text extraction (`unpdf`), OpenAI-compatible + fake embeddings, Prisma pgvector repository + in-memory double, ingest/search/list/delete/reindex use cases, admin CRUD + search routes.
- LLM tool contract + `AgentRunner` with allowlist, Zod validation, timeout/step budget, terminal tools and safe tool errors; tutor tools (search_textbook + four student tools); planner tools live in analytics.
- Assistant messages persist `metaJson.citations` + `metaJson.agent`; SSE emits additive `tool` and `citations` events with fallback to the legacy stream. Prompt injection rules added to `prompt-policy.ts`.
- Frontend: `/admin/knowledge` workspace (upload/paste/list/status/reindex/delete/search), chat citation rendering + transient tool status.
- Seeds: `npm run prisma:seed:knowledge` adds three original non-production sample texts.
- Verified: backend unit + e2e (RAG citation and RAG-disabled scenarios), frontend lint/build.
