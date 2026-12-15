# Design System — AI Chat

> Overrides `MASTER.md` for chat flows only.

**Pages:** `/chat`, `/chat/[conversationId]`

## Layout

- Full-viewport workspace under app header (`h-dvh`, no page scroll outside thread)
- Desktop: history rail + conversation column
- Mobile: conversation first; history in a slide-over drawer
- Composer pinned to bottom of the conversation column

## Job

One job: ask a curriculum-aligned question and continue the Socratic thread, with revisitable history.

## Signature

Socratic dialogue path — assistant bubbles carry a small “معلم هوشمند” mark; user bubbles use primary teal fill. No card grid of features in the chat viewport.

## Copy

Persian, instructional, calm. Prefer “راهنمایی مرحله‌ای” over “جواب آماده”. Errors explain the fix (empty message, daily limit).

## Motion

- New assistant reply: typing dots, then message appear
- Sidebar open/close: 300ms ease-out translate
- Respect `prefers-reduced-motion`

## Avoid

- Dashboard widgets, stat strips, or promo chips in the chat viewport
- Purple AI aesthetic / glow spam
- Emoji reaction rows
