# DESIGN.md

## Visual direction

Professional, modern, minimalist, calm, structured, and consistent.

Deliberately avoided: unnecessary gradients, excessive border radius, decorative
animation, inconsistent spacing, random colours, heavy borders, unnecessary
shadows, and oversized typography.

## Design tokens

All colours are **semantic** tokens defined as CSS custom properties in
`src/app/globals.css` and exposed to Tailwind via `@theme inline`. Light and
dark values live side by side, keyed off `data-theme="dark"`. Components never
contain arbitrary colour values.

### Colours

| Token | Light | Dark | Usage |
| --- | --- | --- | --- |
| `--background` | `oklch(1 0 0)` | `oklch(0.16 0 0)` | Page background |
| `--surface` | `oklch(1 0 0)` | `oklch(0.18 0 0)` | Card surfaces |
| `--surface-secondary` | `oklch(0.975 0.002 240)` | `oklch(0.22 0 0)` | Subtle section backgrounds |
| `--surface-elevated` | `oklch(1 0 0)` | `oklch(0.24 0 0)` | Raised surfaces |
| `--foreground` | `oklch(0.16 0 0)` | `oklch(0.96 0 0)` | Primary text |
| `--muted-foreground` | `oklch(0.478 0 0)` | `oklch(0.72 0 0)` | Secondary text |
| `--border` | `oklch(0.922 0 0)` | `oklch(0.28 0 0)` | Dividers |
| `--border-strong` | `oklch(0.831 0 0)` | `oklch(0.36 0 0)` | Stronger dividers |
| `--primary` | `oklch(0.535 0.174 262)` | `oklch(0.71 0.15 262)` | Primary actions |
| `--primary-foreground` | `oklch(0.99 0 0)` | `oklch(0.14 0 0)` | Text on primary |
| `--primary-hover` | `oklch(0.46 0.174 262)` | `oklch(0.78 0.15 262)` | Hover state |
| `--success` | `oklch(0.5 0.15 150)` | `oklch(0.72 0.16 150)` | Success states |
| `--success-foreground` | `oklch(0.99 0 0)` | `oklch(0.12 0 0)` | Text on success |
| `--warning` | `oklch(0.7 0.16 80)` | `oklch(0.8 0.17 80)` | Warning states |
| `--warning-foreground` | `oklch(0.16 0 0)` | `oklch(0.12 0 0)` | Text on warning |
| `--danger` | `oklch(0.58 0.2 25)` | `oklch(0.74 0.19 25)` | Danger states |
| `--danger-foreground` | `oklch(0.99 0 0)` | `oklch(0.12 0 0)` | Text on danger |
| `--focus-ring` | `oklch(0.535 0.174 262)` | `oklch(0.71 0.15 262)` | Keyboard focus ring |

### Typography

Inter via `next/font/google` (variable: `--font-inter`).

| Style | Size | Weight | Line height | Use |
| --- | --- | --- | --- | --- |
| Display | 2.5rem | bold | 1.2 | Hero headings |
| Heading 1 | 1.875rem | bold | 1.25 | Page titles |
| Heading 2 | 1.5rem | semibold | 1.3 | Section headings |
| Heading 3 | 1.25rem | semibold | 1.4 | Card titles |
| Body | 1rem (16px) | regular | 1.5 | Primary text |
| Body small | 0.875rem | regular | 1.5 | Secondary text |
| Caption | 0.75rem | regular | 1.4 | Labels, hints |
| Label | 0.875rem | medium | 1.4 | Form labels |

### Spacing

4px base scale (Tailwind's default `px` and `py` values map to 0.25rem = 4px).

### Radius

| Token | Value | Use |
| --- | --- | --- |
| `--radius-sm` | 0.25rem | Small elements (badges, inputs) |
| `--radius-md` | 0.5rem | Default (buttons, cards) |
| `--radius-lg` | 0.75rem | Larger cards, modals |
| `--radius-xl` | 1rem | Prominent containers |
| `--radius-2xl` | 1.5rem | Large panels |
| `--radius-full` | 9999px | Pills, avatars |

### Shadows

| Token | Use |
| --- | --- |
| `--shadow-subtle` | Cards, subtle elevation |
| `--shadow-card` | Standard card shadow |
| `--shadow-elevated` | Raised surfaces |
| `--shadow-modal` | Dialogs, overlays |

### Other tokens

| Token | Value | Use |
| --- | --- | --- |
| `--z-header` | 40 | Header |
| `--z-sidebar` | 35 | Sidebar |
| `--z-overlay` | 30 | Overlays |
| `--z-modal` | 50 | Modals |
| `--z-toast` | 60 | Toasts |
| `--transition-fast` | 150ms | Quick interactions |
| `--transition-base` | 200ms | Standard transitions |
| `--transition-slow` | 300ms | Slow animations |
| `--container-content` | 48rem | Main content width |
| `--container-prose` | 65ch | Readable text width |

## Tailwind integration

Tokens are exposed with `@theme inline` in `globals.css`, e.g.
`--color-background` → `bg-background`, `--radius-md` → `rounded-md`.

Theme selection uses `data-theme="dark"` with `next-themes` supporting
`light`, `dark`, and `system`. `suppressHydrationWarning` on `<html>` plus
`disableTransitionOnChange` prevents a flash of the wrong theme on load.

## Responsive behaviour

Mobile-first. The sidebar collapses to a slide-in drawer on mobile
(`lg:hidden` breakpoints). Content widths stay within containers.
Interactive targets remain comfortable on touch screens.

## Accessibility

- Visible keyboard focus indicators (`focus-ring` at 2px) on every interactive
  element.
- Sufficient contrast in both themes (all colour pairs meet WCAG AA).
- Semantic HTML with visible labels for all inputs.
- `prefers-reduced-motion` honoured — all animations reduce to 0.01ms.
- Native HTML semantics used before ARIA; ARIA only where genuinely insufficient
  (dialogs, tabs, menus use Radix primitives with correct ARIA attributes).