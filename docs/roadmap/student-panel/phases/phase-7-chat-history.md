# Phase 7 — Conversation history and polish

- **Status:** done
- **Goal:** make conversation history a first-class, searchable surface, and finish cross-feature polish/cleanup.
- **Depends on:** phase 0; optional phase 3 for citation rendering
- **Estimate:** 4–6 days
- **Feature mapping:** capability 4 (conversation history) + hardening of capabilities 1–3

## Preconditions

- [ ] `Conversation.archivedAt` migration exists (phase 0)
- [ ] Core pages from prior phases are live (at least phases 0–2)

## Tasks

### 1. History API

- [ ] Extend `ListConversationsUseCase` with `q`, `page`, `pageSize`, `archived` (default false).
- [ ] Search title and latest preview with escaped `ILIKE`; cap query length (100).
- [ ] `PATCH /conversations/:id`: `{ title?, archived? }`; title 2..120, trim; ownership.
- [ ] Optional message pagination `GET /conversations/:id/messages?before&limit`.
- [ ] Optional `GET /conversations/:id/export?format=txt` (text/plain attachment, Persian-safe).
- [ ] Update DTOs and Swagger; keep `GET /conversations` response backward compatible (array → paginated object is a breaking change — decide and document; recommended: keep the existing array when no pagination params are sent, or version the shape).

> **Important:** the current frontend expects an array from `GET /conversations`. If you switch to `{items,...}`, update `lib/api/chat.ts` in the same PR and note the change. Prefer additive response fields over a breaking shape.

### 2. History tests

- [ ] Specs: search matching title/preview, escaped wildcards, archived filtering, rename bounds, ownership, pagination.
- [ ] E2E: search, rename, archive, default exclusion.

### 3. Chat sidebar and history page

- [ ] `ChatSidebar`: search input (debounced), pagination/load-more, per-item menu (rename dialog, archive, delete), active state.
- [ ] `/chat/history` page + `ChatHistoryWorkspace`: filters by subject/date, search, continue, rename, archive, delete.
- [ ] Empty/loading/error states; keyboard accessible menus.
- [ ] Message pagination in `ChatWorkspace` if implemented (load older).
- [ ] Citations from phase 3 remain visible and readable.

### 4. Cross-feature polish

- [ ] Replace the legacy `StudentDashboard` fully with `StudentDesktop`; remove dead code.
- [ ] Mobile audit: 360/390/768 widths, bottom sheet, no overflow.
- [ ] Loading skeletons, retries, and error copy consistency across new pages.
- [ ] Persian numbers/dates sweep (scores, durations, timers, counts).
- [ ] Reduced motion and focus rings audit.
- [ ] Confirm empty states direct to the next action.

### 5. Documentation

- [ ] Update `docs/technical-architecture.md`: RAG status, exam attempts, study sessions, messaging, desktop, rank estimate; add new env vars.
- [ ] Update `docs/architecture/codebase-map.md`: new modules (`knowledge`, `messaging`) and expanded ones, with entry files and tests.
- [ ] Update `docs/README.md` with a link to this roadmap folder.
- [ ] Update the status table in this roadmap and `phases/README.md`.

### 6. Final verification

- [ ] Full backend/frontend gates.
- [ ] Swagger walkthrough with all new endpoints.
- [ ] If server environment detected, follow `novis-staging` with backup-first; otherwise print the handoff commands.

## Acceptance criteria

- [ ] History supports search, rename, archive, delete, and paging without breaking existing chat.
- [ ] No dead dashboard code remains.
- [ ] New pages pass the mobile/RTL/a11y checklist.
- [ ] Architecture docs match the tree.
- [ ] Gates green.

## Out of scope

- Full-text search across message bodies (this phase searches title/preview only).
- Conversation sharing or public links.
- Export formats beyond txt (PDF optional).

## Verification

```bash
cd backend && npm run lint:check && npm run test:ci && npm run build
npm run test:e2e -- --runInBand --forceExit
cd ../frontend && npm run lint && npm run build
cd .. && docker compose -f docker-compose.yml config --quiet
```

## Suggested PRs

1. `feat(chat): history search, rename, archive`
2. `feat(chat): history page and sidebar polish`
3. `docs: update architecture, codebase map, and roadmap status`

## Progress log (2026-12-10) — done

- Conversation history: `q`/`page`/`pageSize`/`archived` filtering, title validation, `PATCH /conversations/:id`, paginated messages and txt export. Legacy array response kept when no pagination params are sent.
- Chat sidebar gains debounced search, per-item rename/archive/delete menu and load-more; new `/chat/history` workspace with filters and export.
- Removed the dead legacy `StudentDashboard` component; `HomeDashboard` always uses `StudentDesktop`.
- Docs updated: technical architecture, codebase map, docs index link, all phase status tables.
- Verified: full unit suite, e2e (search/rename/archive), frontend lint/build, prisma validate, compose parity.
