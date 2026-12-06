# LGA UX Specification

## Product Feel
AI automation control center for a professional who uses it daily. Calm, light, precise, dense. Reference feel: Linear, Attio, Vercel dashboard. Not a generic AI dashboard.

## Typography
- Font: Inter (variable)
- Base: 14px (0.875rem)
- Tables: 13px (0.8125rem), tabular numbers for scores and dates
- Page titles: max 20px (1.25rem) semibold
- No display-size headings

## Density
- Table rows: 36–40px height
- Control height: 32px
- Compact paddings on 4px scale
- Lists must show 15+ jobs on 1080p without page scroll

## Surfaces
- Neutral background (`--background`)
- Borders over shadows (`--border`, `--border-strong`)
- Radius: 6–8px max (0.375–0.5rem)
- No gradients, no card-inside-card, no decorative elements

## Color
- One accent color (`--primary`)
- Semantic status tokens (light + dark): success, warning, danger, info, neutral, in-progress (subtle animation, respects reduced motion)
- Score bands as tokens: excellent, strong, moderate, weak
- Pipeline stage colors as tokens
- Always pair color with text or icon

## Layout
- Persistent left sidebar: 240px, collapsible to 56px icons, drawer on mobile
- Thin top bar with page title
- Global automation status chip (Active / Paused / Needs attention)
- Command palette (Cmd+K) for navigation and actions
- Notifications/attention indicator

## Navigation
- Home (Control Center)
- Jobs
- Applications
- CV and Profile
- Activity
- Settings
- Reports is a tab inside Applications
- Sources is a section inside Settings

## Page Width
- Full-width app layout for Jobs and Applications
- Max 1100px for Home, Profile, Settings

## Reusable Primitives to Build
1. **DataTable** — sticky header, sortable, selectable, keyboard navigation
2. **SplitPane** — list left, detail right, resizable
3. **StatusBadge** — semantic status pill
4. **ScoreBadge** — number plus thin bar
5. **StageBadge** — pipeline stage with color token
6. **Timeline** — vertical activity feed
7. **ActivityItem** — single timeline row
8. **AttentionItem** — actionable row with direct action buttons
9. **DiffView** — before/after text comparison
10. **EmptyState** — one clear action
11. **InlineError** — with retry
12. **Skeleton rows** — loading placeholders
13. **Sheet** — side panel
14. **Tooltip** — contextual help
15. **Tabs** — content switching
16. **KeyboardShortcutHint** — inline shortcut label

## AI-Generated Content
- Every AI-generated result labeled "AI-generated" with small badge
- Editable or reviewable

## Accessibility
- WCAG AA in both themes
- Visible focus indicators
- Keyboard-first
- Labels for all icon buttons
- `prefers-reduced-motion` honored

## Responsive
- Desktop-first
- Usable on tablet and phone
- Sidebar collapses to drawer on mobile

## Home (Control Center) — Data-Driven Sections
1. **Automation Status** — chip + primary button (Pause/Resume/Start run), current step if running, last run summary
2. **Needs Your Attention** — AttentionItem rows with direct actions; empty state: "Nothing needs you right now."
3. **Metrics Strip** — compact: new matches, CVs tailored, awaiting approval, applied, interviews, responses
4. **Recent AI Activity** — last 10, human-readable, link to full Activity
5. **Pipeline Overview** — stage counts, each links to filtered Applications
6. **No charts** unless they lead to an action

## Data Sources (Real APIs)
- `/api/attention` — attention items
- `/api/activity` — recent activity
- `/api/automation/status` — automation state
- Existing dashboard queries for metrics/pipeline