# Design System Master File

> **LOGIC:** When building a specific page, first check `design-system/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.

---

**Project:** Novis  
**Updated:** 2026-08-04 (v2 — modern redesign)  
**Direction:** Signal Desk — luminous teal study terminal for Iranian edtech

> Brand: **Novis** / **نوویس**  
> Rejected: notebook lined-paper (felt dated), purple glass SaaS, rose engagement palette, cream+terracotta.

---

## Color Palette

| Role | Hex | CSS Variable |
|------|-----|--------------|
| Primary | `#0D9488` | `--color-primary` |
| Primary Deep | `#0F766E` | `--color-primary-deep` |
| On Primary | `#FFFFFF` | `--color-on-primary` |
| Accent (Apricot) | `#FF8A4C` | `--color-accent` |
| Ink | `#0A1F1E` | `--color-foreground` |
| Mist | `#F3F7F6` | `--color-background` |
| Surface | `#FFFFFF` | `--color-surface` |
| Soft | `#D8EDEA` | `--color-soft` |
| Night | `#052F2E` | `--color-night` |
| Muted text | `#4A6563` | `--color-muted-fg` |
| Border | `#C5D9D6` | `--color-border` |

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
