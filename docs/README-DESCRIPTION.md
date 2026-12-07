# LGA (Lagomium Job Agent) — Full Handoff Description

> Written so another AI (or engineer) can understand the codebase end to end
> without reading every file. It describes what the app actually does today, how
> it is built, its conventions, its current state, and what is still broken or
> missing. Read this before proposing changes.

---

## 1. What this project is

**LGA = Lagomium Job Agent.** A job-search and job-application platform. It
searches many public job sources, dedupes and ingests the postings into a
workspace, scores each job's "fit" against the user's Master CV (a deterministic,
explainable scoring engine), and can prepare tailored application documents.

The original project started as a reusable Next.js SaaS starter. This repo is
**mid-transition**: the job-search core and the full job domain are implemented
(see §3), but some platform pieces named in the original README/architecture are
planned, not built.

**Two mental models matter:**
- **Deterministic code does the work:** fetching, parsing, normalizing,
  de-duplicating, filtering, scoring, persistence, scheduling, reporting.
- **AI does semantics only:** understanding jobs, explaining fit, tailoring a CV,
  writing cover letters. AI is optional; the job-search pipeline works without
  an API key.

**Design principles (from `.clinerules/01-product.md`):**
- Never invent candidate facts. Every generated document is grounded in the
  Master CV.
- Never drop tables or delete user data; migrations are additive.
- No fake data / fake progress / buttons that do nothing.
- Every user-owned table has a `workspaceId`; the workspace is derived from the
  session, never from a request param (multi-tenant ready).
- Every API route: validate with zod, authorize, consistent error shape, log.
- Long-running work = persisted, chunked, resumable background runs with live
  per-step status in the UI.
- No LLM call in a page-render path.

**Constraints worth knowing:**
- Read `ARCHITECTURE.md` before architecture changes; `DESIGN.md` before UI.
- Never let `lib/openrouter` be reachable from the client bundle.
- Production must stay Vercel-compatible; no background processes or local file
  storage reliance.
- Do **not** run `prisma migrate deploy` against the production Neon DB directly
  — create a Neon branch first, test there, then apply. Tests/benchmarks must
  never touch production data.
- Append-only history tables are never updated in place.

---

## 2. Tech stack

| Area | Choice |
| --- | --- |
| Framework | **Next.js 16 App Router** (Server Components by default, `"use client"` only where needed) |
| Language | **TypeScript** (strict) |
| UI | **React 19**, custom components + **Radix UI** primitives |
| Styling | **Tailwind CSS v4** (CSS-first `@theme`, semantic tokens), `next-themes` (light/dark/system) |
| Forms | **React Hook Form** + `@hookform/resolvers` (zodResolver) |
| Validation | **Zod** (v4) |
| Icons | `lucide-react` |
| Class utils | `clsx` + `tailwind-merge`, `class-variance-authority` |
| Toasts | **Sonner** (wrapped in `sonner-toast.tsx` / `toast`) |
| AI | **`@openrouter/sdk`** — **server-side only** |
| Persistence | **Prisma ORM + PostgreSQL** (Neon managed in prod; Docker Postgres 16 locally) |
| Auth | Server-side sessions (hashed opaque token in httpOnly cookie), scrypt password hashing |
| Storage | `@vercel/blob` in prod, filesystem in dev (`LGA_STORAGE_DRIVER`) for CV uploads / exports |
| Background work | Persisted `SearchRun`/`SearchRunItem`, fire-and-forget runner (no in-memory worker) |
| Audit | Append-only `AuditEvent` |
| Testing | **Vitest** (unit/component), **Playwright** (E2E), Testing Library |
| Deploy | **Vercel** |
| Package manager | npm |

Version is `0.1.0` (see `CHANGELOG.md`).

---

## 3. What the app does (feature map)

Navigation is config-driven (`src/features/layout.ts` → `appNavGroups`). Top-level
pages under `src/app/`:

| Page | Purpose |
| --- | --- |
| `/dashboard` | Overview / metrics strip |
| `/discover` | Run discovery across sources, review, assess, prepare jobs |
| `/jobs` | Job listings browse/search/filter/sort (`src/app/(app)/jobs/_components`) |
| `/matches` | Redirects to `/jobs` (fit details live in the Jobs detail panel) |
| `/pipeline` | Application pipeline kanban with stages |
| `/applications` | Applications list + side panel |
| `/cv` | Master CV import / build / versions / review |
| `/job-sources` | Redirects to `/settings/sources` |
| `/settings` | Redirects to `/settings/preferences`; tabs: Job preferences (`/settings/preferences`) and Job sources (`/settings/sources`) |
| `/reports` | Reports + export |
| `/activity` | Activity feed |
| `/agent`, `/workflow`, `/playground` | Agent / workflow demo / AI playground |

**Core job-search flow (the heart of the app):**
1. A `JobSearchProfile` (or ad-hoc run) supplies query/keywords/locations/remote/
   employment/etc.
2. `POST /api/search/run` creates a `SearchRun` (QUEUED) and starts
   `executeDiscoveryRun` (fire-and-forget).
3. The runner reads the profile, fetches from every **enabled**
   `IntegrationConnection`, per source: normalize → dedupe → upsert `JobListing` +
   `JobSourceRef`.
4. Newly discovered jobs without a `MatchAnalysis` are scored against the Master
   CV (`assessJobFit` → deterministic engine), and jobs above the workspace
   `minFitScore` are prepared (tailored documents → `Application` at
   `READY_TO_APPLY`). Failures per job/source are recorded, not fatal.
5. The run finishes (`SUCCEEDED`/`FAILED`); the client polls
   `GET /api/search/runs/[id]` for live per-source status.

**Other major flows:**
- **CV import:** upload PDF/DOCX (or a zip) → extract text (pdf-parse / mammoth)
  → normalize/structure → `CvVersion` → optionally build a `MasterCv` (with
  revisions, append-only). Idempotent, streaming, OCR-aware where needed.
- **Application preparation:** generate a tailored CV + cover letter from the
  Master CV, store versions, move the application stage. Grounded in the CV.
- **Reports:** aggregate activity and export.
- **AI playground / classify / chat:** optional, disabled unless
  `AI_API_ENABLED`; they funnel through the shared OpenRouter client.

**Job sources:** 16 provider types (Greenhouse, Lever, Ashby, Arbetsförmedlingen/
Platsbanken, JobTech JobStream, JobTech Links, Himalayas, Remotive, RemoteOK,
Jobicy, Arbeitnow, EURES, Bundesagentur, USAJOBS, Adzuna, RSS). Each is a
connector in `src/lib/search/connectors.ts`. Keyless ones need only a board
slug/company; Adzuna/Bundesagentur/USAJOBS need credentials (encrypted at rest).
A source "works" only after a live `test()` succeeds; the UI distinguishes
Functional / Configured-not-verified / Needs credential / Not configured.

---

## 4. How it is coded (structure, patterns, boundaries)

```
src/
  app/                     routing (App Router). api/ = route handlers; <page>/ = pages
    api/<domain>/route.ts  HTTP handlers (auth, cv, jobs, applications, search,
                          agent-runs, settings, reports, activity, automation)
    discover/, jobs/, job-sources/, settings/, ...  pages (Server Components by default)
  components/
    ui/                    generic primitives (button, input, dialog, select, ... + data-table,
                           diff-view, score-badge, stage-badge, fit-meter, stepper, split-pane, ...)
    layout/                AppShell, Sidebar, Header, PageHeader, Section, AppLayout
    forms/                 RHF + Zod field components (FormInput, FormSelect, FormSwitch, ...)
    feedback/              toast, empty state, error state, page skeleton, route error
  features/                application-specific business/UI (dashboard, applications,
                           cv-management, job-discovery, job-intelligence, reports, settings, ...)
  hooks/                   client hooks (debounce, disclosure, media query, click-outside, ...)
  lib/
    db/                    Prisma client + workspace-scoped repositories + errors
    repositories/          per-aggregate DB access (base.ts wraps with DbResult + toDbError)
    matching/              pure deterministic scoring engine, mappers, profile loader
    search/                connectors, discovery core, pure helpers
    openrouter/            the ONLY module allowed to import @openrouter/sdk
    auth/                  session + password hashing
    workspace/             resolves session -> workspace context
    security/              AES-256-GCM secret sealing
    storage/               document storage abstraction (blob / fs)
    api/                   response helpers (ok/fail/route), validation
    errors/                AppError + error codes
    env/                   env loading/validation
  server/                  background runners (runner.ts, matcher.ts)
  types/                   shared TS types
  config/                  centralized app config
  styles/                  global CSS / design tokens
  lib/utils.ts             cn() etc.
tests/                     unit/, integration/, components/, e2e/ (never mixed into src)
prisma/                    schema.prisma + migrations/ + seed.ts
docs/                      diagnosis.md, ux-spec.md, screenshots/, progress/*.md
```

**Key patterns and boundaries:**
- **Server vs client:** pages are Server Components; interactive leaves are
  `"use client"`. Domain logic lives server-side; the client only fetches via
  routes and holds view state. `lib/openrouter` is `server-only`.
- **Repositories are the only DB access** and are workspace-scoped. They return
  a discriminated `DbResult` (`{ok:true,data}` / `{ok:false,error}`) and never
  throw raw DB errors (converted via `toDbError`). Never return secrets
  (`secretCiphertext`/`secretHint` stripped).
- **Secrets** (API keys, source credentials) are sealed with AES-256-GCM
  (`LGA_ENCRYPTION_KEY`) and only decrypted server-side.
- **Routing/auth:** `getWorkspaceContext(request)` resolves the session to a
  workspace; open-access mode falls back to a shared dev workspace unless
  `LGA_SHARED_WORKSPACE=false`. The dev seed creates `dev@lagomium.local` with no
  password (auth deferred / shared mode).
- **Error model:** every failure is an `AppError` with a machine `code`, a
  user-safe `message`, an HTTP `status`, and an `isInternal` flag; internal
  details are never exposed. Responses are `{ success:true, data }` on success and
  `{ success:false, error: { code, message } }` on failure.
- **No business logic in generic UI components;** domain logic in `lib/` or
  `features/`, not `components/ui/`.
- **Prompts/domain AI logic** belong in `features/**`, never `lib/openrouter`.
- **Tests** live in `tests/` (unit/integration/components/e2e) and must not make
  paid AI calls (mock OpenRouter).

**Matching engine (`lib/matching/engine.ts`)** — pure, deterministic, weighted
sum of 8 dimensions (skills 0.30, experience 0.20, education 0.12, research 0.10,
seniority 0.08, location 0.10, employment 0.05, salary 0.05). Returns an
inspectable breakdown, matched/missing/concerns/reasons, and a band. Missing data
gets neutral scores (not penalties). An optional AI semantic pass can add a small
clamped delta (`applySemanticDelta`, default ±8) but the deterministic score stays
authoritative. `lib/matching/mappers.ts` maps Prisma entities to engine input
(no synthesized facts). `lib/matching/profile.ts` + `loadMatchProfile` guarantee
a missing Master CV is a clear error, never an empty-profile match.

**Search connectors (`lib/search/connectors.ts`)** — each provider implements
`test(config)` and `fetch(config, query)` returning a `NormalizedJob[]` plus a
status. They never fabricate results; a failed/unexpected response is an
`error` status with a safe message. `lib/search/discover.ts` orchestrates
fetch→dedupe→ingest; `lib/search/pure.ts` has URL/job-key helpers. The runner
(`server/runner.ts`) and matcher (`server/matcher.ts`) are the drivers.

---

## 5. Data model (Prisma)

Major models (full list in `prisma/schema.prisma`):
- **Identity/tenancy:** `User`, `Workspace`, `Membership` (role), `Session`
  (hashed token).
- **CV/profile:** `MasterCv` + `MasterCvRevision` (append-only, versioned),
  `CvVersion`, `CandidateProfile`, `Upload`, `CvStatus`.
- **Sources/discovery:** `IntegrationConnection` (user-configured source with
  encrypted secret), `JobSource` (canonical source row; listings reference it
  via `ensureJobSourceForConnection`), `JobListing` (canonical job),
  `JobSourceRef` (many-per-job provenance), `SearchRun` + `SearchRunItem`,
  `JobSearchProfile`, `WorkspaceSettings`.
- **Matching:** `MatchAnalysis` (latest score per job; unique workspace+job),
  `MatchAssessment` (append-only history).
- **Applications:** `Application`, `ApplicationEvent` (append-only),
  `ApplicationDocument` (versioned), `FollowUp`.
- **AI/agent/cost:** `ProviderAccount`, `ProviderModel`, `Agent` + `AgentRun` +
  `AgentExecution` + `ExecutionAttempt`, `UsageRecord` (cost as NUMERIC with
  actual/estimated/unknown basis), and per-task model configs
  (`PlatformTaskModelConfig`, `WorkspaceTaskModelConfig`, `AgentTaskModelConfig`).
- **Audit:** `AuditEvent` (append-only).

Status enums include `JobSourceType`, `JobListingStatus`, `ApplicationStatus`,
`SearchRunItemStatus`, `JobRunStatus`, `MatchBand`, `EmploymentType`,
`RemotePreference`, `CvStatus`, `UploadStatus`, `CostBasis`, etc.

`ensureJobSourceForConnection` (features/job-discovery/source-sync.ts) bridges a
`IntegrationConnection` to a `JobSource` row idempotently, since listings FK the
`JobSource`. `JobSourceRef` preserves provenance for jobs seen on multiple
sources.

---

## 6. Background jobs / long-running work

No in-memory worker. A route inserts a `SearchRun` (QUEUED) and calls a runner
fire-and-forget; the runner updates the run through `RUNNING` → `SUCCEEDED` /
`FAILED`, recording per-source counts and `sourceResults`. Clients poll
`GET /api/search/runs/[id]`. The Discover page also resumes polling an
active run on load. Drivers: `server/runner.ts` (discovery: fetch→ingest→assess→
prepare) and `server/matcher.ts` (match run). Designed to be moved to a queue
without changing domain code.

---

## 7. Current state — what is built vs. what is planned

**Built and tested (the job-search core):**
- Auth (sessions), workspace model, dev/shared mode.
- CV import (PDF/DOCX/zip), extraction, normalization, versions, Master CV build.
- 16 job connectors, discovery runner, dedupe, ingest, provenance.
- Deterministic matching engine + assessment + threshold gating.
- Application preparation, pipeline kanban, applications.
- Settings (fit threshold, sources, preferences), job-sources management
  (incl. quick-setup), reports, activity.
- A thin agent runtime + execution history + model config + usage/cost models
  (`lib/agent/runtime.ts`, `lib/model-router/resolve.ts`).
- Shared OpenRouter client (chat, streaming, structured, capabilities) with
  allowlist, limits, retries, error normalization.
- Large test suite (see §9).

**Planned / not built (per ARCHITECTURE.md Part 2):**
- Dynamic model discovery from the provider catalog; capability validation.
- `RuntimeTaskOverride`; `scoringConfigVersion` versioning.
- Broader agent platform: Instruction Manager, Tool Registry/Executor, Workflow
  Engine, Context/Memory/Permission Managers — conceptual only.
- Persistent (non-in-memory) rate limiting for production.

**README vs reality:** the top-level `README.md` is stale — it still describes
M0 as "planned" and omits the implemented job core. `ARCHITECTURE.md` Part 1
describes the real current state; trust that over the README. See §10.

---

## 8. Environment / getting started

Copy `.env.example` → `.env`. Key variables:
- `OPENROUTER_API_KEY` (server-only; AI features off unless `AI_API_ENABLED=true`),
  `OPENROUTER_DEFAULT_MODEL`, `OPENROUTER_ALLOWED_MODELS` (operator allowlist),
  `OPENROUTER_SITE_URL`, `OPENROUTER_APP_NAME`, `OPENROUTER_TIMEOUT_MS`.
- AI limits: `MAX_CHAT_MESSAGE_LENGTH`, `MAX_CHAT_TOKENS`,
  `RATE_LIMIT_MAX/WINDOW_MS/PREFIX`, `RATE_LIMIT_PERSISTENT`,
  `AI_ALLOW_IN_MEMORY_DEV_FALLBACK`, `OPENROUTER_MOCK`.
- `DATABASE_URL` (pooled, app) and `DIRECT_URL` (migrations), plus
  `POSTGRES_*` for local Docker.
- `LGA_ENCRYPTION_KEY` (secret sealing), `LGA_SESSION_SECRET`,
  `LGA_STORAGE_DRIVER` (`blob`/`fs`), `LGA_UPLOAD_ROOT`,
  `LGA_CV_MAX_UPLOAD_BYTES`, `LGA_SHARED_WORKSPACE`.
- `SEED_DEV=true` + `LGA_DEV_USER_EMAIL` to create the dev identity/workspace
  (refuses in production).
- `BLOB_READ_WRITE_TOKEN` for Vercel Blob; `E2E_BASE_URL`/`E2E_PORT` for E2E.

Commands: `npm run dev`, `build` (`prisma generate && next build`), `start`,
`lint`, `typecheck`, `test` (vitest), `test:unit`, `test:integration`,
`test:e2e` (playwright), `db:*` (generate/validate/migrate/seed/studio).

---

## 9. Testing

- `tests/unit` — pure logic, routes (mocking prisma/repositories), connectors,
  matching, openrouter, hooks, components (jsdom per file).
- `tests/integration` — real PostgreSQL (Neon/branch or local) exercising CV
  pipeline, master-CV build, persistence, and an MVP end-to-end discovery flow
  (one test hits the live Greenhouse API; it may time out on slow networks).
- `tests/components` — Testing Library / jsdom.
- `tests/e2e` — Playwright (chromium + mobile-chrome) against a dev server in CI
  or a preview build.
- Convention: mock the OpenRouter client in automated tests (no paid calls).
- Latest full `vitest run` passes (see git/progress); the network-dependent
  integration test is the only flaky one.

---

## 10. Known problems / gotchas (so the next AI doesn't get bitten)

1. **Build is currently broken** by pre-existing issues, unrelated to most work:
   - `src/app/settings/preferences/preferences-client.tsx` has unbalanced JSX
     (many `TS17008` / a syntax error near the end).
   - `src/features/cv-review/CvReviewPanel.tsx` is effectively empty (0
      content lines, only `"use client"`), hence the `TS1434` error.
   - `src/app/jobs/page.tsx` imports `./jobs-client`, which does not exist.
   - `src/app/activity/activity-client.tsx` imports `formatDateTime` from
     `lib/utils`, which does not export it.
   These block `next build` / full `tsc`. They are NOT introduced by recent job
   work but must be fixed before a production build. (Verify against `git
   status` — they may be uncommitted in your checkout.)
2. **`README.md` is out of date** (says the core is planned). Update or ignore
   it; use `ARCHITECTURE.md` Part 1.
3. **`JobSource` vs `IntegrationConnection`:** connections are the user-facing
   source (with secrets); `JobSource` is the canonical row listings reference.
   `ensureJobSourceForConnection` keeps them in sync. Don't conflate them.
4. **Fit threshold is 60 by default** (`DEFAULT_MIN_FIT_SCORE`). Jobs below it
   are still discovered/scored but not prepared automatically.
5. **`discover-client.tsx` filters client-side** the first page of <=100 jobs;
   "load more" appends. Sorting/filtering is not server-side on that page.
6. **Discovery query forwarding** was recently changed so every connector
   forwards joined `query`+`keywords`; keep the regression tests
   (`tests/unit/search/job-sources.test.ts`) passing when editing connectors.
7. **No fake data:** if you add features, do not seed illustrative results; the
   app must reflect real sources/state.
8. **`lastUsedAt`/context caching** exists in open-access mode to avoid writes
   per request — be careful adding per-request DB writes to hot paths.

---

## 11. How to explore efficiently (for the next AI)

- Start here: `ARCHITECTURE.md` (Parts 1 & 2), then `prisma/schema.prisma`,
  then `src/server/runner.ts` + `src/lib/search/connectors.ts` +
  `src/lib/matching/engine.ts` (the core), then `src/app/(app)/discover/*`.
- Read `.clinerules/*.md` — they encode the working agreements.
- `docs/diagnosis.md` lists known perf/correctness issues with file:line refs;
  `docs/progress/*.md` are past task summaries.
- Don't scan the whole repo; read only what a task needs. Verify by running
  `npm run typecheck`, the relevant `vitest` file, and (for majors) the build.

---

*This description reflects the working tree at the time it was written. Re-check
`git status`/recent commits for anything changed after it.*
