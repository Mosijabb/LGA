# DESIGN.md

## Visual direction
AI automation control center for a professional who uses it daily. Calm, light, precise, dense. Reference feel: Linear, Attio, Vercel dashboard. Not a generic AI dashboard.

Deliberately avoided: unnecessary gradients, excessive border radius, decorative animation, inconsistent spacing, random colours, heavy borders, unnecessary shadows, oversized typography, card-inside-card nesting.

## Source of truth
The **shipped tokens in `src/app/globals.css`** are authoritative. They were taken
from `design/reference.html` (the visual target named in `CLAUDE.md`), which
uses the same values under shorter names (`--acc` = `--primary`, `--line` =
`--border`, `--r-lg` = `--radius-lg`, `--pop` = `--shadow-pop`, ...). When this
document and the CSS disagree, the CSS wins and this document is fixed.

(An earlier version of this file described an oklch palette, a max radius of
8px, score/stage colour tokens and z-index/transition/container tokens. None of
those were ever shipped; it was rewritten on 2026-12-07 to describe the code.)

## Design tokens
CSS custom properties in `src/app/globals.css`: light values on `:root`, dark
values on `[data-theme="dark"]` (set by `next-themes`). `@theme inline` exposes
them to Tailwind, e.g. `--color-primary` → `bg-primary`, `--radius-lg` →
`rounded-lg`. Components use these utilities, never raw colour values.

### Colours

| Token (utility) | Light | Dark | Usage |
| --- | --- | --- | --- |
| `--background` (`bg-background`) | `#f6f7f9` | `#0f111a` | Page background |
| `--foreground` (`text-foreground`) | `#14172b` | `#f0f1f5` | Primary text |
| `--card`, `--surface` (`bg-card`, `bg-surface`) | `#ffffff` | `#161926` | Cards, panels, inputs |
| `--muted`, `--sunken`, `--accent` (`bg-muted`, `bg-sunken`) | `#f1f2f6` | `#1e2130` | Subtle backgrounds, hover rows |
| `--text-2` (`text-text-2`) | `#454c63` | `#aab0c4` | Secondary text |
| `--muted-foreground` (`text-muted-foreground`) | `#646c84` | `#8a90a6` | Tertiary text, hints |
| `--border`, `--input` (`border-border`) | `#e4e6ee` | `#2a2e42` | Borders |
| `--line-soft` (`border-line-soft`) | `#eceef4` | `#2a2e42` | Inner dividers |
| `--primary`, `--ring` (`bg-primary`, `ring-ring`) | `#4f46e5` | `#918bf3` | The one accent; focus ring |
| `--primary-hover` | `#4338ca` | `#a29cf5` | Primary hover |
| `--primary-foreground` | `#ffffff` | `#0f111a` | Text on primary |
| `--primary-soft` / `--primary-line` | `#eef0ff` / `#d6d9fb` | `#2a284a` / `#3d3a5e` | Selected rows, soft badges |
| `--success` / `--success-soft` | `#0f7a55` / `#e3f5ec` | `#2ec47e` / `#1a3a2e` | Success |
| `--warning` / `--warning-soft` | `#9a5b00` / `#fdf1da` | `#e5a500` / `#3d3200` | Warning |
| `--destructive` / `--destructive-soft` | `#b3261e` / `#fcebe9` | `#f0685d` / `#3d1a18` | Danger (`text-danger` is an alias) |
| `--scrim` (`bg-scrim`) | `rgba(20,23,43,.38)` | same | Backdrop behind drawers and dialogs (reference `.scrim`) |

Aliases kept for older components: `danger` → destructive, `info` → primary,
`surface-elevated` → card, `surface-secondary`/`subtle` → sunken/line-soft,
`border-strong`/`strong` → muted-foreground, `focus-ring` → ring.

Score bands and pipeline stages have **no dedicated tokens**: they map onto the
status colours (success / primary / warning / destructive / muted). Always pair
colour with text or an icon.

### Typography
Inter via `next/font/google` (`--font-inter`); `html` is 14px / 1.5 with
tabular figures enabled globally (`font-feature-settings: "tnum"`).

| Utility | Size | Weight | Use |
| --- | --- | --- | --- |
| `text-page-title` | 22px | 650 | Page titles |
| `text-section-heading` | 14px | 620 | Card / section headings |
| `text-body` | 14px | 400 | Body |
| `text-body-small` | 13px | 400 | Tables, dense lists |
| `text-label` | 13px | 550 | Form labels, controls |
| `text-caption` | 12px | 400 | Metadata, hints |

The reference also uses in-between sizes (12.5px, 13.5px, 14.5px); in the code
these are still arbitrary values (`text-[12.5px]`, ...), see *Known deviations*.

### Radius
| Token (utility) | Value | Use |
| --- | --- | --- |
| `--radius-sm` (`rounded-sm`) | 6px | Buttons, inputs, selects, small controls |
| `--radius` (`rounded`) | 8px | Segmented controls, menus, logo marks |
| `--radius-lg` (`rounded-lg`) | 12px | Cards, sections, tables |
| `rounded-full` | 9999px | Pills, avatars, dots |

Cards are 12px (as in `CLAUDE.md` and the reference). `rounded-md` resolves to
Tailwind's default 6px and is used by a few Radix primitives.

### Shadows
| Token (utility) | Light value | Use |
| --- | --- | --- |
| `--shadow` (`shadow-subtle`) | `0 1px 2px rgba(20,23,43,.04)` | Cards, inputs, buttons |
| `--shadow-pop` (`shadow-modal`) | `0 12px 32px -8px rgba(20,23,43,.22), 0 2px 6px rgba(20,23,43,.06)` | Menus, drawers, dialogs |

Dark mode uses black-based shadows with higher opacity. Borders are preferred
over shadows for structure.

### Layers
`z-overlay` (45), `z-sidebar` (50) and `z-modal` (60) are defined as utilities
in `globals.css`. The sticky top bar uses `z-20`; the detail drawer uses `z-40`
(scrim) / `z-50` (panel).

## Layout system
- **Shell**: rendered once by `src/app/(app)/layout.tsx` for every signed-in
  page, so it persists across navigation. `/login` is outside the group.
- **Sidebar**: 240px, fixed on desktop (`lg` and up), a slide-in drawer below.
- **Top bar**: 56px, sticky, translucent background with blur, 1px bottom
  border; breadcrumb, global search (Ctrl/Cmd K), theme toggle, account menu.
- **Page container**: max 1480px, padding 28px (desktop) / 20px 16px (mobile).
- **Detail panel**: inline column at `xl`, overlay drawer (with scrim) below.

## Responsive behaviour
Desktop-first. Sidebar collapses to a drawer below `lg`. Interactive targets stay
comfortable on touch screens (min 44px for `.sel`/`.chk` below 860px).

## Known deviations (design debt)
Measured on 2026-12-07 (`grep` over `src/**/*.tsx`):
- ~550 arbitrary `[...]` values remain, mostly type sizes (`text-[12.5px]` ×75,
  `text-[13px]` ×65, `text-[13.5px]` ×22, ...), control heights (`h-[34px]`),
  letter-spacing and widths. They copy the reference's exact measurements.
  **Non-blocking, deliberately not swapped:** there is no exact-equivalent
  token. The root font size is 14px, so Tailwind's rem-based spacing scale is
  not px-exact (`h-8.5` = 2.125rem = 29.75px, not 34px), and the `text-*` role
  utilities also set line-height/weight, so `text-[13px]` → `text-body-small`
  would change line boxes. Replacing them needs a px type/size scale in
  `@theme` plus a visual review.
- Shadows: 2026-12-07 the arbitrary `shadow-[var(--shadow)]` /
  `shadow-[var(--shadow-pop)]` were swapped for `shadow-subtle` / `shadow-modal`
  wherever that is provably identical. Verified on the compiled CSS: the rule
  bodies are byte-identical (`--tw-shadow:var(--shadow)` / `var(--shadow-pop)`),
  and tailwind-merge puts both forms in the same class group, so `cn()` resolves
  conflicts the same way. The one exception that mattered was Card `muted`
  (base shadow + `shadow-none`, decided by CSS source order); Card now applies
  either the base or the muted classes, never both, which renders the same.
  Known bug kept as is (non-blocking, visible fix needs a design call): the
  active Pipeline card combines the base shadow with
  `shadow-[inset_3px_0_0_var(--primary)]`. Both set `--tw-shadow`; the base
  shadow sorts later in the compiled CSS (before and after the swap), so the
  active inset bar does not show. The active card is still marked by its
  `border-primary-line` border.
- Radii without a token: `rounded-[4px]` ×11, `rounded-[7px]` ×2, `rounded-[5px]` ×1.
- Dark `--primary` is `#918bf3` (reference: `#7c74f0`) and `--primary-hover`
  `#a29cf5` (reference `#8b84f2`), changed 2026-12-07: the reference value on
  `--primary-soft` (active nav item, avatar, selected rows, soft badges) is
  3.74:1, an axe "serious" color-contrast failure; `#918bf3` is 4.79:1 there
  and 6.1:1 on cards. Light mode is unchanged.
- Brand mark: `bg-gradient-to-br from-indigo-500 to-indigo-700` with an inset
  `rgba(255,255,255,0.18)` ring (sidebar, app layout, login), matching the
  reference's only gradient.
- `company-logo.tsx` uses a fixed hex palette for initials avatars (6 pairs).
- (Fixed 2026-12-07) The mobile navigation drawer and the Radix dialog
  overlay used `bg-foreground/40`, which turned into a light veil in dark mode.
  Both now use the `--scrim` token (`bg-scrim`), like the detail drawer.

## Accessibility
- Visible keyboard focus indicators (`focus-ring` at 2px) on every interactive element
- Sufficient contrast in both themes. Checked 2026-12-07 for the main text/background
  and status/soft pairs: all ≥ 4.5:1 (lowest: dark `--primary` on `--primary-soft` 4.79,
  light `--success` on `--success-soft` 4.71, light `--muted-foreground` on `--background` 4.87)
- Semantic HTML with visible labels for all inputs
- `prefers-reduced-motion` honoured — all animations reduce to 0.01ms
- Native HTML semantics used before ARIA; ARIA only where genuinely insufficient (dialogs, tabs, menus use Radix primitives with correct ARIA attributes)
- Every icon button has `aria-label`
- Color never used alone to convey meaning
- Automated check: `tests/e2e/a11y.spec.ts` runs axe-core (WCAG 2.1 A/AA) on
  the sign-in page, every main page and the mobile drawer, in light and dark
  mode; serious/critical violations fail the suite (CI runs it against a
  production build with a seeded user)

## Animation
Subtle only: 100–150ms transitions for hover, focus, expand/collapse (the detail drawer slides in 250ms, as in the reference). In-progress states use a subtle pulse (opacity) that respects `prefers-reduced-motion`. No decorative animations.