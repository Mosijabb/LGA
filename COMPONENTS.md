# COMPONENTS.md

> This document describes the **current** component library. Feature-specific
> components live under `src/features/**` (CV management, job discovery,
> matching, applications, reports) and reuse the generic primitives below. The
> primitives are reusable and independent of that domain work.

## `components/ui/` — generic primitives

| Component | Props | Variants | Notes |
| --- | --- | --- | --- |
| `Button` | `variant`, `size`, `loading`, `loadingText`, `asChild`, `disabled` | primary, secondary, outline, ghost, danger, link × sm, md, lg, icon | Loading state disables to prevent double-submission |
| `Input` | `type`, `error`, `disabled`, native input props | — | `error` sets `aria-invalid` and danger border |
| `Textarea` | `rows`, `error`, `disabled`, native textarea props | — | Same error treatment as `Input` |
| `Select` | native select props | — | Radix Select, portalled content |
| `Checkbox` | native checkbox props | — | Radix Checkbox, supports indeterminate |
| `Switch` | native switch props | — | Radix Switch, `role="switch"` |
| `Label` | `htmlFor`, native label props | — | Radix Label, always visible |
| `Card` | `variant` | card, muted | Header, Title, Description, Body, Footer slots |
| `Badge` | `variant` | neutral, primary, success, warning, danger, outline | Status pill |
| `Avatar` | `src`, `name`, `fallback`, `size`, `initials` | sm, md, lg | Image with initials fallback |
| `Separator` | `orientation`, `decorative` | horizontal, vertical | Radix Separator |
| `Skeleton` | `className` | — | Pulsing placeholder |
| `Spinner` | `label`, `size` | sm, md, lg | `role="status"`, `aria-live="polite"` |
| `Progress` | `value`, native props | — | Radix Progress, `aria-valuenow` etc. |
| `EmptyState` | `title`, `description`, `icon`, `action` | — | Optional icon and action content |
| `ErrorState` | `title`, `description`, `onRetry`, `retryLabel`, `icon` | — | `role="alert"`, retry action |
| `Dialog` | Radix Dialog props | — | Focus management, Escape closes, focus returns |
| `DialogContent` | `showCloseButton` | — | Optional close button |
| `ConfirmationDialog` | `open`, `onOpenChange`, `title`, `description`, `confirmLabel`, `cancelLabel`, `variant`, `isConfirming`, `onConfirm`, `onCancel` | default, destructive | Destructive variant adds warning icon + danger button |
| `DropdownMenu` | Radix DropdownMenu props | — | CheckboxItem, RadioItem, Sub, Separator, Shortcut |
| `Tabs` | Radix Tabs props | — | Roving focus, arrow-key navigation |
| `Popover` | Radix Popover props | — | Non-modal floating panel |
| `ThemeToggle` | `className` | — | Light / dark / system via `next-themes` |

### New primitives (Task 4A)

| Component | Props | Variants | Notes |
| --- | --- | --- | --- |
| `DataTable` | `columns`, `data`, `sortable`, `selectable`, `onRowClick`, `emptyState` | — | Sticky header, keyboard navigation, row selection |
| `SplitPane` | `left`, `right`, `defaultSplit`, `minSize` | — | Resizable list/detail pane |
| `StatusBadge` | `variant`, `label` | success, warning, danger, info, neutral, in-progress | Semantic status pill with icon |
| `ScoreBadge` | `score`, `maxScore`, `showBar` | excellent, strong, moderate, weak | Number + thin progress bar |
| `StageBadge` | `stage`, `count` | new, ready-to-apply, applied, screening, interviewing, offer, rejected, archived | Pipeline stage with color token |
| `Timeline` | `items`, `reverse` | — | Vertical activity feed |
| `ActivityItem` | `icon`, `title`, `description`, `timestamp`, `href`, `metadata` | — | Single timeline row |
| `AttentionItem` | `title`, `description`, `priority`, `action`, `timestamp` | high, medium, low | Actionable row with direct action button |
| `DiffView` | `before`, `after`, `contextLines` | — | Before/after text comparison |
| `InlineError` | `message`, `onRetry`, `retryLabel` | — | Error banner with retry action |
| `Sheet` | `open`, `onOpenChange`, `children`, `side` | left, right | Side panel (Radix Sheet) |
| `Tooltip` | `content`, `children`, `side` | — | Contextual help (Radix Tooltip) |
| `KeyboardShortcutHint` | `shortcut`, `label` | — | Inline shortcut label (e.g., ⌘K) |

## `components/layout/`

| Component | Props | Notes |
| --- | --- | --- |
| `AppShell` | `children`, `groups`, `header`, `brand`, `className` | Responsive sidebar (240px, collapsible to 56px) + header, mobile drawer |
| `AppLayout` | `children`, `className` | Client wrapper that renders `AppShell` with the shared nav tree, brand and theme toggle. Rendered once by `src/app/(app)/layout.tsx` (pages do not wrap themselves); the breadcrumb label comes from the path |
| `Sidebar` | `groups`, `currentPath`, `onNavigate`, `collapsed`, `className` | Configuration-driven navigation |
| `Header` | `title`, `breadcrumbs`, `actions`, `className` | Page header bar |
| `PageHeader` | `title`, `description`, `breadcrumbs`, `actions`, `metadata`, `className` | Canonical page heading |
| `Section` | `title`, `description`, `actions`, `toolbar`, `children`, `className` | Semantic content section |
| `SectionToolbar` | `children`, native div props | Right-aligned controls |

`appNavGroups` (in `src/features/layout.ts`) is the single source of truth for
the application navigation tree, shared by every page in the `(app)` route group.

Navigation (Task 4A): Home, Jobs, Applications, CV and Profile, Activity, Settings.
Reports is a tab inside Applications. Sources is a section inside Settings.

## `components/forms/`

| Component | Props | Notes |
| --- | --- | --- |
| `FormInput` | `name`, `label`, `description`, `error`, `inputProps` | RHF Controller + Input. Renders RHF/Zod validation errors automatically; `error` overrides them |
| `FormTextarea` | `name`, `label`, `description`, `error`, `textareaProps` | RHF Controller + Textarea. Same automatic error rendering |
| `FormSelect` | `name`, `label`, `options`, `description`, `error`, `placeholder`, `selectProps` | RHF Controller + Select. Same automatic error rendering |
| `FormCheckbox` | `name`, `label`, `description`, `error`, `checkboxProps` | RHF Controller + Checkbox. Same automatic error rendering |
| `FormSwitch` | `name`, `label`, `description`, `error`, `switchProps` | RHF Controller + Switch. Same automatic error rendering |
| `FormProvider` | `config`, `children` | RHF + Zod resolver wrapper (required context for `FormInput` etc.) |
| `useZodForm` | `schema`, `defaultValues`, `onSubmit` | Typed form hook. Wrap its fields in RHF's `FormProvider` (or use `FormProvider`) so `Controller`-based fields get context |
| `useFormReset` | `defaultValues`, `onReset` | Form reset helper |

## `components/feedback/`

| Component | Props | Notes |
| --- | --- | --- |
| `toast` | `success`, `info`, `warning`, `error`, `dismiss` | Centralized Sonner wrapper |
| `ToastProvider` | — | Single `<Toaster />` in root layout |

## `features/`

Feature modules hold domain logic, prompts and schemas (never generic UI
primitives). Interactive UI lives here as `"use client"` components and is
composed by pages in `app/`.

| Feature | Description |
| --- | --- |
| `dashboard/` | Legacy dashboard (superseded by Home Control Center) |
| `cv-management/` | Master CV schemas (`schemas.ts`), completeness + structure (`structure.ts`), `master-from-import.ts`, and the `import/` pipeline (upload → extract → OCR-aware parse) |
| `job-discovery/` | Deterministic fit assessment (`assess-job.ts`), source registry/sync (`source-registry.ts`, `source-sync.ts`, `curated-companies.ts`), `JobDetailPanel`, and client helpers (`job-actions.ts`) for assess/prepare |
| `job-intelligence/` | AI match skill: prompts/schemas (`skills.ts`, `schemas.ts`), the server-only execution `runner.ts`, and the combined deterministic + semantic assessment (`assess-job-semantic.ts`) |
| `applications/` | Preparation (`prepare-application.ts`), grounded CV/cover-letter generation (`generate-documents.ts`), `threshold.ts` gate, `pipeline.ts`, `document-filename.ts`, `ApplicationSidePanel` |
| `reports/` | Activity report generation (`activity-report.ts`) |
| `structured/` | `classify.ts` — a small Zod + JSON-Schema example wired to the shared OpenRouter service |
| `layout.ts` | `appNavGroups` — the single source of truth for the navigation tree |
| `settings/`, `ai-playground/` | Reserved (currently empty); their former clients now live under `app/` |

### New feature modules (Task 4A)

| Feature | Description |
| --- | --- |
| `home/` | Control Center page components: `AutomationStatusSection`, `AttentionSection`, `MetricsStrip`, `RecentActivitySection`, `PipelineOverviewSection` |

Prompts and schemas stay in `features/**` and are pure (unit-testable). The
module that actually calls the model (`job-intelligence/runner.ts`) is
`server-only` and is never imported by a client component.

## Other component directories

`components/auth/` holds `SessionProvider` (client session context).
`components/common/` and `components/data-display/` are reserved and currently
empty.

## New pages (Task 4A)

| Page | Description |
| --- | --- |
| `/` (Home) | Control Center — automation status, attention items, metrics strip, recent AI activity, pipeline overview |
| `/jobs` | Jobs list (full-width layout) — to be built |
| `/applications` | Applications list with Reports tab (full-width layout) — to be updated |
| `/cv` | CV and Profile (max 1100px) — to be updated |
| `/activity` | Activity timeline — to be built |
| `/settings` | Settings with Sources section (max 1100px) — to be updated |

## Design tokens reference

See `DESIGN.md` (source of truth: `src/app/globals.css`, from `design/reference.html`).

- **Base font**: 14px Inter, tabular numbers
- **Page title**: 22px / 650 (`text-page-title`)
- **Radius**: `rounded-sm` 6px (controls), `rounded` 8px, `rounded-lg` 12px (cards)
- **Accent color**: `--primary` (indigo `#4f46e5` light, `#7c74f0` dark)
- **Status colors**: success, warning, destructive (each with a `-soft` background); info is an alias of primary
- **Score bands / pipeline stages**: mapped onto the status colours (no dedicated tokens)
- **Borders over shadows**: `--border`, `--line-soft`; shadows `shadow-subtle`, `shadow-modal`
- **Spacing**: Tailwind 4px scale

## Naming conventions

- Components are PascalCase, exported as named exports.
- Variants use `class-variance-authority` (CVA) with a single `cva()` call.
- Props use semantic names (`variant`, `size`, `error`, `disabled`) — no boolean
  piles for unrelated concerns.
- Every component supports `className` for composition.
- No component-specific colours — all colours reference design tokens.
