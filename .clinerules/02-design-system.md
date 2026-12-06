# 02 — Design system

- Read `DESIGN.md` before UI work.
- Use semantic design tokens only (`bg-primary`, `text-muted-foreground`, …).
- Never hardcode arbitrary colour values, radii, shadows or spacing.
- Maintain light and dark themes; do not create component-specific colours.
- Support `prefers-reduced-motion` and visible keyboard focus.
- Base font size: 14px. Tables: 13px with tabular numbers.
- Max radius: 8px. No gradients, no card-in-card, no decorative elements.
- Borders over shadows. One accent color (`--primary`).
- Desktop-first, usable on tablet and phone.