# Changelog

## [Unreleased] — consolidation of the job-search apps (2026-12-07)

LGA is now the only job-search app. The useful parts of Lagomium Job Agent
(FastAPI), Job Radar (`job searcher python`), job-search-agent and job agent
vercel were ported; those apps are archived read-only. Rules and provenance:
[docs/DOMAIN_RULES.md](docs/DOMAIN_RULES.md).

### Added
- Job sources: Teamtailor career sites, Workable, SmartRecruiters, Science
  Careers, Nature Careers (new "academic" group), JSearch and Reed (own key).
  23 sources in total. Response formats checked against the live endpoints.
- Cross-source dedupe: one listing per job across sources (company + title
  core + city, with Göteborg = Gothenburg style city aliases); the other
  sources are linked to it.
- Matching: hard-requirement gates (required language, software-engineering
  role, PhD required, entry-level vs 8+ years) cap or lower the fit score and
  are listed under Concerns; an interview-chance estimate in the job panel.
- Documents: PDF export (A4, selectable text, one-page cover letter) and
  automatic checks on every tailored CV and cover letter (facts against the
  Master CV, prohibited phrases, markup artefacts, editor notes).

### Fixed
- RSS sources returned 0 jobs for every feed (the parser's regex never
  captured the tag text).
- Settings → Job sources: "(optional)" fields were required; an RSS feed URL
  could not be entered; every key field was labelled "appId:appKey";
  Bundesagentur/USAJOBS asked for the API key in a plain-text field.
- USAJOBS requests were rejected: the API needs the registered email as
  User-Agent.
- Feed items without an id were inserted again on every discovery run.
- The generated cover letter used a prohibited phrase ("considering my
  application").
- The match prompt pasted job-ad text next to the candidate facts with no
  boundary; the ad is now marked untrusted and its instructions are ignored.

### Removed
- Dead duplicates: `repositories/jobs.ts` (an early copy of the listing,
  source and application repositories), the unused repositories barrel,
  `db/scope.ts`; stale `docs/build-errors*.txt` and `.phase-1-notes.md`; a
  test upload that was committed under the ignored `.lga/` folder.

## [Unreleased] — deploy prep (2026-12-07)

### Changed
- Migration 0008 applied to Neon production (tested on a throwaway branch first).
- Vercel runs Node 24 (`engines.node: "24.x"`, the version CI tests with;
  Vercel ignores `.nvmrc` and would otherwise use its newest default).
- Vercel functions run in `fra1` (`vercel.json`), next to the Neon database in
  `eu-central-1`, instead of the US-East default.
- `npm audit`: 8 high → 0. Overrides put the transitive `zod` (under
  `@vercel/blob`) on the app's own 4.6.x, and Prisma's config loader on
  patched `effect` 3.22.6 and `deepmerge-ts` 8.0.2. None of these code paths
  saw user input.

### Fixed
- Build warning "Custom Cache-Control headers detected": removed the redundant
  `/_next/static` rule. Next already serves those assets as immutable in
  production; the rule also made `next dev` cache unhashed assets.

## [Unreleased] — ship pass (2026-12-07)

### Fixed
- Editing the Master CV always failed: the page sent the Master CV id to the
  legacy upload route (404). The career objective now saves through
  `PATCH /api/cv/master` (with a revision).
- The Master CV card said "No content extracted yet" for every CV built from an
  import; it now shows the structured profile.
- Home "documents to review" looked for document kind `CV`, which is never
  stored (`TAILORED_CV`); it now lists applications awaiting approval.
- Raw values on Home (`follow_up`, `ASSESSED` → `AWAITING_APPROVAL`, US dates).
- Hard-coded "MJ" initials; the shell shows the signed-in user.
- Pipeline: the active card's accent bar was hidden by the base shadow.

### Added
- Job preferences exclusions and salary are applied: discovery skips excluded
  companies and title words, automatic preparation never prepares an excluded
  job, the salary range feeds the fit score, and concerns explain both.

### Changed
- Settings: tabs for Job preferences and Job sources (own routes); one
  validated preferences form with an unsaved-changes bar. `/settings`,
  `/matches` and `/job-sources` redirect.
- Sign-in page redesign; Jobs shows one stage badge; Activity fits a laptop
  screen; consistent "Dec 7, 2026" dates.

## [Unreleased] — ship readiness (2026-12-07)

### Security
- SSRF hardening for user-supplied RSS/feed URLs: `lib/net/safe-fetch.ts`
  (validated, DNS-pinned, per-hop redirect checks, 5 MB cap, deadlines) plus
  save/test-time checks.
- Sessions require a current workspace membership; revoked sessions are deleted.
- `POST /api/agent/recover` never fails executions younger than 5 minutes.
- One `fail()` helper that always hides internal messages; every path/query
  parameter validated with zod (400 instead of 500/ignored filters).
- `markConnectionSync` is workspace-scoped.

### Added
- Upstash Redis REST rate limiter (zero-dependency), selected when
  `UPSTASH_REDIS_REST_URL`/`TOKEN` are set.
- Startup environment validation (`src/instrumentation.ts`), fail closed in
  production.
- axe-core accessibility checks in the Playwright suite (light + dark).
- `SHIP_CHECKLIST.md`, `docs/DECISIONS.md`.

### Fixed
- The AI rate limiter was re-created per request, so no limit was enforced.
- Jobs workplace filter offered Hybrid/On-site, which the data cannot tell
  apart; now Remote / Not remote / Not specified. Discover offers Any / Remote.
- Mobile drawer and dialog backdrops turned light in dark mode (now `--scrim`).

## [Unreleased] — audit & fixes

### Fixed
- **Streaming dropped every delta.** `streamChat` yielded deltas but the terminal
  `done` frame carried `text: ""`, so clients (and the playground) received an
  empty final message. Deltas are now accumulated and the final text is returned;
  partial text received before a mid-stream provider error is preserved too.
- **The chat route built a malformed provider request** (`maxCompletionTokens` in
  one branch, `maxTokens` in the other, via loose `Record` casting). It now passes
  a typed `OpenRouterChatRequest` consistently and aborts the upstream stream when
  the client disconnects.
- **Form validation errors never rendered.** `FormInput`/`FormTextarea`/
  `FormSelect`/`FormCheckbox`/`FormSwitch` read RHF's `invalid` but never the
  error message, so submit failures were invisible (only `aria-invalid`). They
  now render the RHF/Zod message; `error` still overrides it.
- **`useZodForm` double-wrapped the submit handler**, producing
  `e?.preventDefault is not a function` when the form was submitted. It now builds
  `handleSubmit` once and exposes it directly.
- **The workflow demo used uncontrolled inputs never registered with RHF**, so
  validation could not run and the step never advanced. It now uses the form
  components; the step schemas match the field names.
- **`/settings` crashed with a 500** (`Cannot read properties of null
  (_names)`) because its `useZodForm` forms did not provide RHF context to the
  `Form*` components. Each form is now wrapped in RHF's `FormProvider`.
- **`/dashboard` and `/settings` rendered outside the app shell** (no sidebar or
  navigation). They now render inside `AppLayout`, which also adds the shared
  navigation tree (`appNavGroups`).
- **Theme toggle caused a hydration mismatch** (its label changed between the
  server and first client render). It now renders a stable placeholder until
  hydrated via `useHydrated` (`useSyncExternalStore`, no cascading render).
- **The playground disabled/loading states had no `<main>` landmark**, breaking
  the "works without a key" smoke assertion and main-landmark a11y.

### Added
- `AppLayout` and `appNavGroups` for the authenticated area.
- `useHydrated` hook and `form-field-error` shared error resolver.
- `form-field-error` + `useHydrated` exports; new unit tests for the streaming
  contract, form validation/submit, and theme hydration.
- The multi-step workflow now uses the real form components and reflects
  validation errors inline.

### Changed
- E2E selectors are scoped (drawer, form submit) and the playground disabled
  test reflects the current no-chat-UI UX; a jsdom `ResizeObserver` stub was
  added so Radix Select/menu component tests run in jsdom.

## [1.0.0] — 2026-12-02

### Added
- Next.js 16 App Router with TypeScript strict mode
- Tailwind CSS v4 design system with semantic CSS tokens (light/dark/system themes)
- Inter font via `next/font`, `next-themes` for theme persistence
- Reusable UI component library: Button, Input, Textarea, Select, Checkbox, Switch, Label, Badge, Card, Avatar, Separator, Skeleton, Spinner, Progress, EmptyState, ErrorState
- Interactive components: Dialog, ConfirmationDialog, DropdownMenu, Tabs, Popover, ThemeToggle
- Layout system: AppShell, Sidebar (config-driven), Header, PageHeader, Section
- Form components: FormInput, FormTextarea, FormSelect, FormCheckbox, FormSwitch with React Hook Form + Zod
- Feedback: centralized Sonner toast wrapper, ToastProvider
- Shared OpenRouter integration (`src/lib/openrouter/`): server-side client, config validation, model allowlist, service layer (chat, streaming, capabilities), error normalization
- AI route handler: `POST /api/ai/chat` with streaming (SSE), body size limits, model allowlist validation, rate limiting
- Rate-limit interface with in-memory implementation (dev/tests only); production requires persistent limiter
- AI Playground: model selector, streaming response, token display, system prompt, export
- Dashboard: summary cards, quick actions, recent activity (demo data)
- Settings: profile, password, notifications, danger zone (client-side state only)
- Hooks: useDebounce, useDisclosure, useClickOutside, useMediaQuery, useActiveStep
- Error handling: AppError model, standardized error codes, API response utilities (`ok`, `fail`, `handleRouteError`)
- Environment validation: server-side Zod schema for OpenRouter and AI config
- Testing: Vitest (unit + component), React Testing Library, Playwright (E2E)
- 135 passing tests across 16 test files

### Removed
- Prisma / @prisma/client (database — not in approved stack)
- NextAuth / @auth/prisma-adapter (authentication — not in approved stack)
- bcryptjs (password hashing — part of removed auth)
- Auth middleware, auth routes, settings API routes, playground API routes (depended on removed auth/database)

### Security
- `OPENROUTER_API_KEY` is server-only; never exposed to browser
- Model IDs validated against server-side allowlist
- Generation limits enforced server-side (max tokens, message length, timeout)
- Rate limiting runs before any OpenRouter call
- Internal errors never leak stack traces or provider details to clients

### Docs
- README.md — installation, environment config, OpenRouter setup, Vercel deployment
- ARCHITECTURE.md — stack, folder layout, rules, server/client boundaries, API conventions
- DESIGN.md — visual direction, tokens, typography, spacing, radius, shadows, accessibility
- COMPONENTS.md — component inventory, props, variants, naming conventions
- CHANGELOG.md — this file
