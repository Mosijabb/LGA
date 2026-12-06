# DESIGN.md

## Visual direction
AI automation control center for a professional who uses it daily. Calm, light, precise, dense. Reference feel: Linear, Attio, Vercel dashboard. Not a generic AI dashboard.

Deliberately avoided: unnecessary gradients, excessive border radius, decorative animation, inconsistent spacing, random colours, heavy borders, unnecessary shadows, oversized typography, card-inside-card nesting.

## Design tokens
All colours are **semantic** tokens defined as CSS custom properties in `src/app/globals.css` and exposed to Tailwind via `@theme inline`. Light and dark values live side by side, keyed off `data-theme="dark"`. Components never contain arbitrary colour values.

### Colours

| Token | Light | Dark | Usage |
| --- | --- | --- | --- |
| `--background` | `oklch(1 0 0)` | `oklch(0.145 0 0)` | Page background |
| `--surface` | `oklch(1 0 0)` | `oklch(0.18 0 0)` | Card / panel surfaces |
| `--surface-secondary` | `oklch(0.97 0 0)` | `oklch(0.20 0 0)` | Subtle section backgrounds, hover rows |
| `--surface-elevated` | `oklch(1 0 0)` | `oklch(0.22 0 0)` | Raised surfaces (dropdowns, sheets) |
| `--foreground` | `oklch(0.145 0 0)` | `oklch(0.985 0 0)` | Primary text |
| `--muted-foreground` | `oklch(0.55 0 0)` | `oklch(0.7 0 0)` | Secondary text |
| `--border` | `oklch(0.92 0 0)` | `oklch(0.26 0 0)` | Dividers, borders |
| `--border-strong` | `oklch(0.88 0 0)` | `oklch(0.32 0 0)` | Stronger dividers, focus rings |
| `--primary` | `oklch(0.55 0.18 262)` | `oklch(0.7 0.15 262)` | Primary actions, accent |
| `--primary-foreground` | `oklch(0.99 0 0)` | `oklch(0.14 0 0)` | Text on primary |
| `--primary-hover` | `oklch(0.48 0.18 262)` | `oklch(0.78 0.15 262)` | Hover state |
| `--success` | `oklch(0.55 0.15 150)` | `oklch(0.7 0.14 150)` | Success states |
| `--success-foreground` | `oklch(0.99 0 0)` | `oklch(0.12 0 0)` | Text on success |
| `--warning` | `oklch(0.7 0.15 80)` | `oklch(0.8 0.16 80)` | Warning states |
| `--warning-foreground` | `oklch(0.145 0 0)` | `oklch(0.12 0 0)` | Text on warning |
| `--danger` | `oklch(0.58 0.22 25)` | `oklch(0.7 0.2 25)` | Danger states |
| `--danger-foreground` | `oklch(0.99 0 0)` | `oklch(0.12 0 0)` | Text on danger |
| `--info` | `oklch(0.55 0.15 220)` | `oklch(0.7 0.14 220)` | Info states |
| `--info-foreground` | `oklch(0.99 0 0)` | `oklch(0.12 0 0)` | Text on info |
| `--in-progress` | `oklch(0.55 0.15 220)` | `oklch(0.7 0.14 220)` | In-progress (animated, respects reduced motion) |
| `--focus-ring` | `oklch(0.55 0.18 262)` | `oklch(0.7 0.15 262)` | Keyboard focus ring |

**Score bands (tokens)**
| Token | Light | Dark |
| --- | --- | --- |
| `--score-excellent` | `oklch(0.55 0.15 150)` | `oklch(0.7 0.14 150)` |
| `--score-strong` | `oklch(0.55 0.15 200)` | `oklch(0.7 0.14 200)` |
| `--score-moderate` | `oklch(0.7 0.15 80)` | `oklch(0.8 0.16 80)` |
| `--score-weak` | `oklch(0.58 0.22 25)` | `oklch(0.7 0.2 25)` |

**Pipeline stage colors (tokens)**
| Token | Light | Dark |
| --- | --- | --- |
| `--stage-new` | `oklch(0.55 0.18 262)` | `oklch(0.7 0.15 262)` |
| `--stage-screening` | `oklch(0.55 0.15 200)` | `oklch(0.7 0.14 200)` |
| `--stage-interview` | `oklch(0.7 0.15 80)` | `oklch(0.8 0.16 80)` |
| `--stage-offer` | `oklch(0.55 0.15 150)` | `oklch(0.7 0.14 150)` |
| `--stage-rejected` | `oklch(0.58 0.22 25)` | `oklch(0.7 0.2 25)` |
| `--stage-archived` | `oklch(0.55 0 0)` | `oklch(0.6 0 0)` |

Always pair color with text or icon.

### Typography
Inter via `next/font/google` (variable: `--font-inter`).

| Style | Size | Weight | Line height | Use |
| --- | --- | --- | --- | --- |
| Page title | 1.25rem (20px) | semibold | 1.3 | Page titles |
| Section heading | 1rem (16px) | semibold | 1.4 | Section headings |
| Body | 0.875rem (14px) | regular | 1.5 | Primary text |
| Body small | 0.8125rem (13px) | regular | 1.5 | Tables, dense lists |
| Caption | 0.75rem (12px) | regular | 1.4 | Labels, hints, metadata |
| Label | 0.8125rem (13px) | medium | 1.4 | Form labels |

Tabular numbers (`font-variant-numeric: tabular-nums`) for scores, dates, counts.

### Spacing
4px base scale. Tailwind's default `px`/`py` values map to 0.25rem = 4px.
Compact paddings: `p-1` (4px), `p-1.5` (6px), `p-2` (8px).

### Radius
| Token | Value | Use |
| --- | --- | --- |
| `--radius-sm` | 0.25rem (4px) | Badges, inputs, small elements |
| `--radius-md` | 0.375rem (6px) | Default: buttons, cards, panels |
| `--radius-lg` | 0.5rem (8px) | Larger cards, sheets, modals |
| `--radius-full` | 9999px | Pills, avatars |

Max radius 8px. No `radius-xl` or `radius-2xl`.

### Shadows
| Token | Value | Use |
| --- | --- | --- |
| `--shadow-subtle` | `0 1px 2px 0 rgb(0 0 0 / 0.03)` | Cards, subtle elevation |
| `--shadow-elevated` | `0 4px 8px -2px rgb(0 0 0 / 0.08)` | Sheets, dropdowns, raised surfaces |
| `--shadow-modal` | `0 12px 24px -4px rgb(0 0 0 / 0.12)` | Dialogs, overlays |

No heavy shadows. Borders preferred over shadows for panels.

### Other tokens
| Token | Value | Use |
| --- | --- | --- |
| `--z-header` | 40 | Header |
| `--z-sidebar` | 35 | Sidebar |
| `--z-overlay` | 30 | Overlays |
| `--z-modal` | 50 | Modals |
| `--z-toast` | 60 | Toasts |
| `--transition-fast` | 100ms | Quick interactions |
| `--transition-base` | 150ms | Standard transitions |
| `--container-content` | 1100px | Max content width for Home, Profile, Settings |
| `--container-full` | 100% | Full-width for Jobs, Applications |

## Tailwind integration
Tokens are exposed with `@theme inline` in `globals.css`, e.g. `--color-background` → `bg-background`, `--radius-md` → `rounded-md`.

Theme selection uses `data-theme="dark"` with `next-themes` supporting `light`, `dark`, and `system`. `suppressHydrationWarning` on `<html>` plus `disableTransitionOnChange` prevents a flash of the wrong theme on load.

## Layout system
- **Sidebar**: 240px fixed, collapsible to 56px (icons only), drawer on mobile (`lg:hidden` breakpoint)
- **Top bar**: 40px height, sticky, thin border, page title + global automation status chip + command palette trigger + attention indicator
- **Content**: Full-width for Jobs/Applications, max 1100px for Home/Profile/Settings
- **Page padding**: 16px (mobile), 24px (desktop)

## Responsive behaviour
Desktop-first. Sidebar collapses to slide-in drawer on mobile. Content widths respect containers. Interactive targets remain comfortable on touch screens (min 44px).

## Accessibility
- Visible keyboard focus indicators (`focus-ring` at 2px) on every interactive element
- Sufficient contrast in both themes (all colour pairs meet WCAG AA)
- Semantic HTML with visible labels for all inputs
- `prefers-reduced-motion` honoured — all animations reduce to 0.01ms
- Native HTML semantics used before ARIA; ARIA only where genuinely insufficient (dialogs, tabs, menus use Radix primitives with correct ARIA attributes)
- Every icon button has `aria-label`
- Color never used alone to convey meaning

## Animation
Subtle only: 100–150ms transitions for hover, focus, expand/collapse. In-progress states use a subtle pulse (opacity) that respects `prefers-reduced-motion`. No decorative animations.