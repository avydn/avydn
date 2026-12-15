# Design System — Student Dashboard (Home)

> Overrides `MASTER.md` for `/home` when role is student.

**Page:** `/home` (Student Home / داشبورد دانش‌آموز)

## Job

One job: show academic progress at a glance and route the student into targeted practice (weak topics → AI chat).

## Layout

- App header + scrollable main (`max-w-5xl`)
- Top welcome band with key metrics (overall, peer delta, streak, weekly questions)
- Chart pair: radar (subjects) + line (weekly trend), then full-width bar comparison
- Weak topics + today’s study plan side-by-side
- Recent activity list (links into chat history when available)

## Charts

- SVG-only for radar + weekly line
- Subject comparison uses HTML **signal lanes**: teal fill for student score, constellation peer pin for anonymous average, large high-contrast score typography
- Always show peer average (anonymous) alongside student series
- Captions / legends explain the dual series in Persian

## Signature

Progress constellation echo — soft teal/apricot blurs behind the welcome band; mastery bars use primary→accent gradient on weak topics only. Subject comparison peer marker reuses the constellation node motif.

## Copy

Persian, calm, actionable. Prefer “تمرین با معلم هوشمند” over generic “شروع”. Note mock/frontend data only in the welcome subcopy, not as a banner.

## Motion

- Page load: existing mesh + light section entrance via layout (no heavy stagger on charts)
- Hover: lift on weak-topic rows / primary CTAs (200ms)
- Respect `prefers-reduced-motion`

## Data

- Frontend mock only: `lib/dashboard/mock-dashboard.ts`
- Seeded per user id/grade for stable demo numbers
- Recent activity may pull conversation summaries from mock chat storage

## Avoid

- Purple analytics aesthetic
- Dense KPI strip without charts
- Revealing peer identity
- Parent analytics widgets on this page (parents use `ParentHome` / parent-dashboard)
