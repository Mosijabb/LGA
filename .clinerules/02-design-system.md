# 02 — Design system

- Read `DESIGN.md` before UI work. The tokens in `src/app/globals.css` (taken from
  `design/reference.html`) are the source of truth; DESIGN.md documents them.
- Use semantic design tokens only (`bg-primary`, `text-muted-foreground`, …).
- Never hardcode arbitrary colour values, radii, shadows or spacing.
- Maintain light and dark themes; do not create component-specific colours.
- Support `prefers-reduced-motion` and visible keyboard focus.
- Base font size: 14px. Tables: 13px with tabular numbers.
- Radius tokens: 6px controls (`rounded-sm`), 8px (`rounded`), 12px cards (`rounded-lg`).
  No new gradients (the brand mark is the one exception), no card-in-card, no decorative elements.
- Borders over shadows. One accent color (`--primary`).
- Desktop-first, usable on tablet and phone.