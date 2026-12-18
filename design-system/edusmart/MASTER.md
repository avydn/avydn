# Design System Master File

> **LOGIC:** When building a specific page, first check `design-system/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.

---

**Project:** Novis  
**Updated:** 2026-08-04 (v2 — modern redesign); 2026-12-19 (#188 WCAG AA contrast pass)  
**Direction:** Signal Desk — luminous teal study terminal for Iranian edtech

> Brand: **Novis** / **نوویس**  
> Rejected: notebook lined-paper (felt dated), purple glass SaaS, rose engagement palette, cream+terracotta.

---

## Color Palette

| Role | Hex | CSS Variable |
|------|-----|--------------|
| Primary | `#0D9488` | `--color-primary` |
| Primary Deep | `#0F766E` | `--color-primary-deep` |
| Primary Strong | `#0B7268` (dark `#2DD4BF`) | `--color-primary-strong` |
| On Primary | `#FFFFFF` (dark `#042F2E`) | `--color-on-primary` |
| Accent (Apricot) | `#FF8A4C` | `--color-accent` |
| Accent Ink | `#A03F0F` (dark `#FFB088`) | `--color-accent-ink` |
| Ink | `#0A1F1E` | `--color-foreground` |
| Mist | `#F3F7F6` | `--color-background` |
| Surface | `#FFFFFF` | `--color-surface` |
| Soft | `#D8EDEA` | `--color-soft` |
| Night | `#052F2E` | `--color-night` |
| Muted text | `#4A6563` | `--color-muted-fg` |
| Border | `#C5D9D6` | `--color-border` |

## Contrast (WCAG 2.x, #188)

`accent` and `primary` stay for fills, icons and decoration. Text uses
`accent-ink` / `primary-deep`, and filled surfaces carrying text use
`primary-strong`. Ratios below are measured from the tokens in
`frontend/src/app/globals.css` and asserted by
`frontend/src/lib/design/contrast.test.ts`.

| Pair | Light | Dark | Minimum |
|------|-------|------|---------|
| `accent-ink` text on `surface` | 6.54 | 9.04 | 4.5 (text) |
| `accent-ink` text on `soft` (hover) | 5.36 | 7.45 | 4.5 (text) |
| `night` text on `accent` (badges) | 6.19 | 8.68 | 4.5 (text) |
| `primary-deep` text on `surface` | 5.47 | 6.45 | 4.5 (text) |
| `primary-strong` text on `surface` | 5.80 | 8.63 | 4.5 (text) |
| `on-primary` on `primary-strong` (`.btn-primary`, chat bubble, chips) | 5.80 | 7.77 | 4.5 (text) |
| `on-primary` on `primary-deep` | 5.47 | 5.81 | 4.5 (text) |
| `primary` icon on `surface` | 3.74 | 8.63 | 3 (non-text) |
| `on-primary` icon on `primary` (icon buttons) | 3.74 | 7.77 | 3 (non-text) |

Notes: light `accent-ink` is `#A03F0F` rather than the suggested `#B34A14`
because `#B34A14` only reaches 4.41:1 on the `soft` hover background.
`bg-accent` badges carry `text-night` at >= 11px, never white at 10px.

## Typography

- **Latin brand / display:** Syne (geometric, bold)
- **Persian / UI:** Vazirmatn
- Scale: hero brand 4–6rem, section 2–2.5rem, body 1rem / 1.75

## Signature

**Curriculum constellation** — glowing nodes + arcs that visualize an AI-guided learning path. Appears in hero as the dominant atmosphere and echoes in smaller UI accents.

## Motion

- Page load: staggered hero (brand → copy → CTA → constellation)
- Scroll: fade/slide 12–20px, springy icon tiles
- Hover: 200ms lift + glow on interactive surfaces
- Respect `prefers-reduced-motion`

## Avoid

- Lined notebook paper as primary look
- Purple gradients, acid-green-on-black, cream+terracotta
- Emoji icons
- Motion without meaning
