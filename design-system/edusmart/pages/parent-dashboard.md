# Design System — Parent Dashboard (Home)

> Overrides `MASTER.md` for `/home` when role is parent.

**Page:** `/home` (Parent Home / داشبورد اولیاء)

## Job

One job: show the linked child's academic progress at a glance, surface attention alerts, and give the parent a weekly summary plus check-in questions.

## Layout

- App header + scrollable main (`max-w-5xl`)
- Welcome band with child-focused metrics (overall, peer delta, streak, weekly questions) + invite code chip
- Attention alerts list (urgent / attention / info)
- Chart pair: radar (subjects) + line (weekly trend), then full-width subject comparison (`audience="parent"`)
- Weekly report + check-in questions side-by-side
- Weak topics + recent activity / strong topics

## Charts

- Reuse student SVG radar + line charts
- Subject comparison uses parent copy (“نمره فرزند”, third-person summary)
- Always show anonymous peer average alongside child series

## Signature

Same progress constellation echo as student home — soft teal/apricot blurs; mastery bars on weak topics only.

## Copy

Persian, calm, parent-facing. Prefer “وضعیت [نام فرزند]” over generic “داشبورد”. Note mock/frontend data only in the welcome subcopy, not as a banner.

## Motion

- Match student home: light section presence, 200ms hover on interactive rows/buttons
- Respect `prefers-reduced-motion`

## Data

- Frontend mock only: `getParentDashboard()` in `lib/dashboard/mock-dashboard.ts`
- Child resolved from invite code (demo parent → آوا محمدی)
- Weekly report download is a local text blob (PDF stand-in), not a backend export
- Check-in answers are local UI state only

## Avoid

- Student second-person copy (“تو”, “جلوتری”)
- Deep-linking parents into student AI chat as primary CTA
- Purple analytics aesthetic
- Dense KPI strip without charts or alerts
