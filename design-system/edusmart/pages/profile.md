# Design System — Profile

> Overrides `MASTER.md` for `/profile` only.

**Page:** `/profile` (تکمیل / ویرایش پروفایل)

## Job

One job: finish or update the account so home and parent linking work — grade (۱–۱۲) / track / subjects for students, invite code for parent↔child.

## Layout

- App header + scrollable main (`max-w-2xl`)
- Identity band (name, role, email, grade if set)
- Student: invite-code panel with copy
- Parent: linked-child summary when code matches a mock student
- Edit form panel (same fields as first-time setup)

## Signature

Soft teal/apricot blurs behind the identity band (same constellation echo as home). Invite code uses mono tracking, not a promo chip stack.

## Copy

Persian, instructional. First setup: “تکمیل پروفایل و ادامه”. Later edits: “ذخیره تغییرات” and stay on page. Mention mock/frontend storage only in the identity subcopy.

## Motion

- Copy success: brief check label (~1.8s)
- Hover: 200ms border lift on chips / buttons
- Respect `prefers-reduced-motion`

## Data

- Frontend mock only: `lib/auth/mock-auth.ts` + localStorage users/session
- Student `inviteCode` generated on first complete (demo: `NOVIS-9A2K`)
- Parent `childInviteCode` links via `findStudentByInviteCode`

## Avoid

- Dashboard charts or chat widgets on this page
- Purple AI aesthetic / glow spam
- Redirecting after every edit (only redirect after first-time complete)
