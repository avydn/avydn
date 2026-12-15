# Phase 5 — Demo messenger

- **Status:** done
- **Goal:** a working student ↔ support/teacher demo messenger with unread state and a safe, non-production autoresponder.
- **Depends on:** phase 0
- **Estimate:** 5–7 days
- **Feature mapping:** capability 5 (messenger demo)

## Preconditions

- [ ] Phase 0 schema includes `MessageThread`, `ThreadParticipant`, `DirectMessage`
- [ ] `MESSAGING_DEMO_AUTOREPLY` config exists
- [ ] A support account strategy chosen (decision D3): seeded support user or thread owned by a platform admin

## Tasks

### 1. Module skeleton

- [ ] `backend/src/modules/messaging/` module, controller, exception filter, facade, DTOs.
- [ ] Register in `app.module.ts`; no cycle with ai-tutor.
- [ ] Domain errors: `NOT_FOUND`, `FORBIDDEN`, `VALIDATION`, `RATE_LIMITED`.

### 2. Domain

- [ ] `domain/thread.ts`: participant rules, last-message update, unread computation (`lastReadAt` vs messages), preview truncation.
- [ ] `domain/message.ts`: content trim, 1..2000, no empty/whitespace, no HTML.
- [ ] Specs: unread math (none/one/many), preview, authorization.

### 3. Persistence and use cases

- [ ] `MessagingRepository` interface + Prisma + in-memory double.
- [ ] `getOrCreateSupportThread` idempotent per student (transaction; unique-ish guard).
- [ ] `listThreads` with unread and preview.
- [ ] `listMessages` paginated, participant-only.
- [ ] `sendMessage` (rate limit, updates `lastMessageAt`).
- [ ] `markRead` (sets `lastReadAt=now`).
- [ ] `simulateReply` (dev/test only).
- [ ] Demo autoresponder inside the read/send path: transaction + re-check last message + max 3 replies + ≥4s delay; no-op in production or when disabled.
- [ ] Specs: idempotent thread, participant denial, autoresponder once, max replies, disabled flag.

### 4. Controller

- [ ] Routes from `03-api-contracts.md` under `/messaging`.
- [ ] Send throttle 20/60s.
- [ ] 404 for non-participants (do not reveal thread existence).
- [ ] `simulate-reply` returns 404 in production.
- [ ] Swagger metadata.

### 5. Seed/support account

- [ ] Document the support account creation (seed script or config `MESSAGING_SUPPORT_USER_ID`).
- [ ] Welcome message inserted with the first thread.
- [ ] Non-production only for demo content.

### 6. Frontend

- [ ] `lib/api/messaging.ts` + `lib/messaging/types.ts`.
- [ ] `/messages` page + `MessagingWorkspace`, `ThreadList`, `MessagePane`, `MessageComposer`.
- [ ] Two-pane desktop / single-pane mobile.
- [ ] Poll every 4s only when visible and open; stop on unmount; backoff on errors.
- [ ] Optimistic send + retry; read marker debounced.
- [ ] Unread badge in `AppShell` and the desktop `messagesUnread` widget.
- [ ] Demo label "پشتیبانی (دمو)"; no attachments.
- [ ] Empty/loading/error states.

### 7. E2E

- [ ] Thread creation is idempotent.
- [ ] Send → simulate reply → list shows both in order.
- [ ] Read clears unread.
- [ ] Non-participant gets 404.
- [ ] Autoresponder disabled in production-like config.

## Acceptance criteria

- [ ] Student can open one support thread, send messages, and see demo replies.
- [ ] Unread count is correct and clears on read.
- [ ] No duplicate threads or duplicate autoresponder replies under concurrent reads.
- [ ] Production has no automatic replies.
- [ ] Gates green.

## Out of scope

- WebSocket/SSE realtime, group threads, attachments, push/email/SMS.
- Teacher inbox UI (support replies can be seeded/simulated in the demo).
- Message editing/deletion/typing indicators.

## Verification

```bash
cd backend && npm run lint:check && npm run test:ci && npm run build
npm run test:e2e -- --runInBand --forceExit
cd ../frontend && npm run lint && npm run build
```

## Suggested PRs

1. `feat(messaging): threads, messages, read state`
2. `feat(messaging): demo autoresponder and messages UI`

## Progress log (2026-12-10) — done

- Messaging module: threads/participants/direct messages, unread/read math, content rules, idempotent support thread, 20/60s send throttle, 404 for non-participants, dev/test-only `simulate-reply`.
- Demo autoresponder runs on the next read/write only (≥4s delay, ≤3 canned replies) and is disabled in production; support account from `MESSAGING_SUPPORT_USER_ID` or first `platform_admin`.
- Desktop `messagesUnread` widget + AppShell unread badge; frontend `/messages` two-pane workspace with visibility-aware 4s polling, optimistic send and debounced read.
- Verified: domain/use-case specs, e2e idempotent thread → send → reply → read → hidden from others, frontend lint/build.
