# COMPONENTS.md

> This document describes the **current** component library (M0). LGA will add
> feature-specific components under `src/features/**` (job discovery, matching,
> agent/model configuration, execution history) in later milestones; those are
> **planned** and not part of this inventory. The generic primitives below are
> reusable and unchanged by that work.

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

## `components/layout/`

| Component | Props | Notes |
| --- | --- | --- |
| `AppShell` | `children`, `groups`, `header`, `className` | Responsive sidebar + header, mobile drawer |
| `AppLayout` | `children`, `className` | Client wrapper that renders `AppShell` with the shared nav tree + theme toggle |
| `Sidebar` | `groups`, `currentPath`, `onNavigate`, `collapsed`, `className` | Configuration-driven navigation |
| `Header` | `title`, `breadcrumbs`, `actions`, `className` | Page header bar |
| `PageHeader` | `title`, `description`, `breadcrumbs`, `actions`, `metadata`, `className` | Canonical page heading |
| `Section` | `title`, `description`, `actions`, `toolbar`, `children`, `className` | Semantic content section |
| `SectionToolbar` | `children`, native div props | Right-aligned controls |

`appNavGroups` (in `src/features/layout.ts`) is the single source of truth for
the application navigation tree, shared by every page wrapped in `AppLayout`.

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

| Feature | Description |
| --- | --- |
| `dashboard/` | DashboardClient — summary cards, quick actions, recent activity |
| `settings/` | SettingsClient — profile, password, notifications, danger zone tabs |
| `ai-playground/` | PlaygroundClient — model selector, streaming chat, token display |
| `structured/` | `classify.ts` — a domain example (Zod schema + JSON-Schema descriptor) demonstrating how AI prompts/schemas belong in `features/**` and are wired to the shared OpenRouter service |

> **Planned (not yet implemented):** feature surfaces for job discovery, candidate
> profiles, matching, agent/model configuration, and execution history will be
> added under `src/features/**` in later milestones, reusing the primitives above.

## Naming conventions

- Components are PascalCase, exported as named exports.
- Variants use `class-variance-authority` (CVA) with a single `cva()` call.
- Props use semantic names (`variant`, `size`, `error`, `disabled`) — no boolean
  piles for unrelated concerns.
- Every component supports `className` for composition.
- No component-specific colours — all colours reference design tokens.