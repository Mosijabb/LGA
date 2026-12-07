# ARCHITECTURE.md

This document has two parts: the **current implementation** (what the code does
today) and the **planned LGA direction** (what is designed but not yet built).
Read the current section before changing code; the planned section is context for
future milestones and is not implemented in M0.

---

## Part 1 — Current implementation (M0)

### Fixed stack

| Area | Technology |
| --- | --- |
| Framework | Next.js 16 App Router |
| Language | TypeScript (`strict: true`) |
| UI | React 19 |
| Styling | Tailwind CSS v4 (CSS-first `@theme`) |
| Components | Custom components + Radix UI primitives |
| Icons | `lucide-react` |
| Validation | Zod |
| Forms | React Hook Form + `@hookform/resolvers` |
| Class management | `clsx` + `tailwind-merge` |
| Variants | `class-variance-authority` |
| Theme | `next-themes` (light / dark / system) |
| Toasts | Sonner |
| AI | `@openrouter/sdk` (server-side only) |
| Persistence | Prisma ORM + PostgreSQL (Neon managed in production, Docker PostgreSQL 16 locally) |
| Auth | Server-side sessions (hashed opaque tokens in an httpOnly cookie), scrypt password hashing |
| Object storage | `@vercel/blob` in production, filesystem in development (CV uploads, document exports) |
| Background jobs | Persisted job runs (`SearchRun` + `SearchRunItem`) driven by a fire-and-forget runner |
| Audit | Append-only `AuditEvent` log |
| Testing | Vitest + React Testing Library, Playwright |
| Deployment | Vercel |
| Package manager | npm |

Persistence is **Prisma + PostgreSQL**: Neon managed in production (pooled
`DATABASE_URL` for the app, direct `DIRECT_URL` for migrations) and Docker
Compose PostgreSQL 16 locally. Migrations are SQL files in `prisma/migrations`
applied with `prisma migrate deploy` (`npm run db:deploy`). The build only runs
`prisma generate && next build`: it does **not** migrate, so a deploy that
ships a new migration needs `npm run db:deploy` against the direct Neon URL
first (see `SHIP_CHECKLIST.md`). CI applies all migrations to a fresh
PostgreSQL 16 in the `database` and `e2e` jobs.

Authentication is **session-based** (server-side `Session` rows; a hashed opaque
token in an httpOnly cookie) and every user-owned row is scoped by
`workspaceId`. The job-search core is implemented: discovery and source
connectors, the deterministic matching engine, applications and generated
documents, persisted background runs, and an append-only audit log. See the
sections below. AI features stay disabled until a provider is configured.

## Folder layout

```
src/
  app/              routing and composition (Server Components by default)
    api/            route handlers (auth, cv, jobs, applications, search, agent-runs,
                    settings, reports)
    (app)/          route group for every signed-in page (not part of the URL):
      layout.tsx    renders the AppShell once, so it persists across navigation
      error.tsx     fallback error boundary inside the shell
      page.tsx      Home (/)
      <pages>/      activity, applications, cv, dashboard (redirect), discover,
                    jobs, job-sources, matches, pipeline, reports, settings
    login/          public sign-in page (outside the shell)
    layout.tsx      root layout (Inter font, next-themes, toast provider)
    globals.css     design tokens + base styles
    error.tsx       error boundary
    not-found.tsx   404 page
  components/
    ui/             generic primitives (button, input, dialog, …)
    layout/         AppShell, Sidebar, Header, PageHeader, Section
    forms/          RHF + Zod field components
    feedback/       toast, empty state, error state
    data-display/   (reserved)
    common/         (reserved)
    auth/           SessionProvider (client session context)
  features/         dashboard, settings, ai-playground, structured,
                    cv-management, job-discovery, job-intelligence,
                    applications, reports, layout.ts
  hooks/            reusable client hooks
  lib/
    db/             Prisma client + workspace-scoped repositories
    matching/       deterministic matching engine + mappers + shared Master CV loader
    ai/             ai-execute.ts (structured AI execution) + rate-limit/
    openrouter/     shared AI service layer (client, config, models, errors, service)
    model-router/   model selection/resolution for a task
    agent/          agent runtime (queue, attempts, recovery)
    search/         discovery connectors + run helpers
    auth/           sessions + password hashing
    workspace/      session-derived workspace resolution
    security/       secret encryption/decryption
    storage/        CV upload + document storage drivers
    api/            route-handler helpers (auth, JSON, error normalization)
    errors/         AppError model, error codes
    env/            validated server-side environment (validate.ts runs at
                    startup from src/instrumentation.ts; fails closed in production)
    net/            SSRF-safe outbound fetch for user-supplied URLs (ip-policy, safe-fetch)
    validation/     Zod parsing helpers
    utils/          cn() class-merging helper
    logger.ts       structured, redacting logger
  instrumentation.ts  startup hook: central environment validation
  server/           runner.ts (discovery) + matcher.ts (matching) background runners
  config/           centralized application configuration
  types/            shared TypeScript definitions
scripts/            one-off dev/ops scripts (e.g. bench-match.ts)
tests/
  unit/             utility, repository, route, matching, OpenRouter, hook tests
  integration/      PostgreSQL-backed tests (skipped when no DB is reachable)
  components/       component tests
  e2e/              Playwright E2E tests
```

### Rules

1. `app/` handles routing and composition only — no business logic.
2. `components/ui/` is generic; it must never contain application-specific logic.
3. `lib/openrouter/` is the **only** module allowed to import `@openrouter/sdk`.
4. `OPENROUTER_API_KEY` must never appear in a file reachable from the client
   bundle. Server-only modules import `server-only`, so a client import is a
   build error rather than a silent leak.
5. Server components by default; client components only for interactivity.
6. Every AI request is model-validated and rate limited. (The initial access
   policy is `OPENROUTER_ALLOWED_MODELS` when configured; otherwise the provider
   catalog is the source of truth for what is selectable — see Part 2.)
7. Data access goes through the workspace-scoped repositories in
   `lib/db/repositories`. Every user-owned table is scoped by `workspaceId`; the
   workspace is derived from the session, never from a request parameter.
8. Long-running work (discovery, matching, AI generation) runs as a persisted,
   chunked, resumable background run (`SearchRun` + `SearchRunItem`). The request
   enqueues the run and returns; no LLM call runs in a page render path.
9. Domain prompts and schemas live in `features/**`; shared infrastructure lives
   in `lib/**`.

## Persistence, workspaces and data model

PostgreSQL via Prisma. The schema (`prisma/schema.prisma`) models the full
job-search domain and is only ever migrated additively:

- **Identity & tenancy**: `User`, `Workspace`, `Membership` (role),
  `Session` (hashed opaque token, revocable). Every user-owned row carries a
  `workspaceId`, and the workspace is resolved from the session.
- **Profile / Master CV**: `MasterCv` + `MasterCvRevision` (append-only,
  versioned), `CvVersion`, `CandidateProfile`, `Upload`, `CvStatus`.
- **Sources & discovery**: `IntegrationConnection`, `JobSource`,
  `JobListing` (canonical job), `SearchRun` + `SearchRunItem`, `JobSearchProfile`.
- **Matching**: `MatchAnalysis` (unique per `workspaceId + jobId`, stores the
  score, band, breakdown and matched/missing/concern/reason lists).
- **Applications**: `Application`, `ApplicationEvent`, `ApplicationDocument`
  (versioned), `FollowUp`, `WorkspaceSettings`.
- **AI execution & cost**: `ProviderAccount`, `ProviderModel`,
  `Agent` + `AgentRun` + `AgentExecution` + `ExecutionAttempt`,
  `UsageRecord` (cost as `NUMERIC` with an actual/estimated/unknown basis),
  and the per-task model configs (`PlatformTaskModelConfig`,
  `WorkspaceTaskModelConfig`, `AgentTaskModelConfig`).
- **Audit**: `AuditEvent` (append-only).

## Background jobs

Long-running work uses the persisted-run pattern rather than an in-process
worker. A route creates a `SearchRun` (`QUEUED`) and starts a runner with a
fire-and-forget call; the runner moves the run through `RUNNING` →
`SUCCEEDED`/`FAILED` and records per-step counts. The client polls
`GET /api/search/runs/[id]` for progress. Two runners exist today:

- `src/server/runner.ts` — `executeDiscoveryRun`: fetch → ingest → assess →
  prepare.
- `src/server/matcher.ts` — `executeMatchRun`: load the Master CV → score →
  batched persist.

This is intentionally driver-agnostic so it can be moved to a queue worker
without changing the domain code.

## Matching

`lib/matching/engine.ts` is a pure, deterministic, weighted scoring engine
(skills, experience, education, research, seniority, location, employment,
salary) that returns an inspectable breakdown. `POST /api/jobs/match` loads the
active Master CV through the shared `loadMatchProfile` loader (a missing CV is a
clear 400, never an empty-profile match), queries only the jobs being matched,
records a `SearchRun` and hands scoring + batched writes to `executeMatchRun`.
An optional AI semantic pass can add a small, clamped delta
(`lib/matching/engine.ts` `applySemanticDelta`) while the deterministic score
stays authoritative and reproducible.

`GET /api/jobs?sortBy=score` orders in the database: one page of
`MatchAnalysis` rows ordered by score (ties: newest job first), then unscored
jobs fill the rest of the page (`lib/db/score-pagination.ts`). Unscored jobs
are always last.

### MatchAnalysis vs MatchAssessment

Two tables store match results with different purposes:

| Table | Purpose | Cardinality |
|-------|---------|-------------|
| **MatchAnalysis** | *Latest* fit score per job (unique per `workspaceId + jobId`). Used for UI display, thresholds, and pipeline decisions. Updated in place on every re-assessment. | One per job per workspace |
| **MatchAssessment** | *Append-only history* of every assessment. Every re-assessment appends a row with the exact inputs (`jobContentHash`, `masterCvVersion`, `scoringConfigVersion`, weights, breakdown) so the audit trail is complete and replayable. Never updated in place. | Many per job per workspace |

The repository function `upsertMatchAnalysisWithHistory` (in `lib/db/repositories/match-analysis.ts`) updates **both** tables in a single transaction: it upserts the latest result in `MatchAnalysis` and appends the full assessment payload to `MatchAssessment`. This guarantees the current result and the audit trail are always consistent.

## Applications and documents

`features/applications/prepare-application.ts` generates a tailored CV and cover
letter **grounded in the Master CV** and writes them, with the application, in
one transaction (an application is only `READY_TO_APPLY` when both documents
exist). Nothing is submitted automatically.

## Server/client boundaries

- **Server Components** handle data fetching, routing composition, and any
  server-only logic (OpenRouter calls, environment access, etc.).
- **Client Components** (`"use client"`) are used only where interactivity,
  browser APIs, or client state are required (forms, dialogs, theme toggle, etc.).
- The OpenRouter client (`src/lib/openrouter/client.ts`) is server-only by
  construction — it is never imported by any `"use client"` module.

## API conventions

All API routes use a consistent response format:

**Success:**
```json
{ "success": true, "data": { ... } }
```

**Failure:**
```json
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "..." } }
```

Error codes map to HTTP status codes (400, 401, 403, 404, 413, 429, 500, 502, 503, 504).
Internal errors never expose stack traces, API keys, or provider details to clients.

## OpenRouter architecture

```
Application UI
  → Application AI services (prompts, business logic)
  → Shared OpenRouter client (auth, models, streaming, errors, retries)
  → OpenRouter API (multiple providers through one gateway)
```

The shared service in `src/lib/openrouter/` owns:
- Authentication (server-side API key, never exposed to browser)
- Model validation (against the operator allowlist when configured; otherwise the
  provider catalog is the source of truth for what is selectable)
- Generation limits (max tokens, message length, timeout)
- Streaming (via `app/api/ai/chat/route.ts` with SSE)
- Error normalization (provider errors → safe `AppError` instances)
- Usage metadata (token counts from provider responses)

Note: the current shared service is the foundation. The planned model router
(Part 2) will add selection/resolution and cost tracking **on top of** it rather
than replacing it, so there is a single owner of the SDK and of request limits.

## Security boundaries

- **Sessions and workspaces.** `getWorkspaceContext` (used by `route()` and
  every page) resolves the session and then requires a current `Membership`
  of the user in the session's workspace. Removing a membership revokes access
  on the next request and deletes the orphaned session.
- **Input validation.** Every JSON body, path segment and query parameter goes
  through zod (`lib/api/params.ts`: `parseIdParam`, `parseQuery`, `isoDate`,
  `csvList`). Invalid input is a 400 `VALIDATION_ERROR`, never a silently
  ignored filter or a Prisma 500.
- **Outbound requests (SSRF).** The only user-controlled host the server
  fetches is an RSS/custom feed URL. It goes through `lib/net/safe-fetch.ts`:
  http(s) only, no credentials, DNS resolved once with every address checked
  against `lib/net/ip-policy.ts` (private, loopback, link-local/metadata,
  CGNAT, multicast, reserved, IPv4-mapped/compatible IPv6, NAT64 to private,
  6to4/Teredo, ULA), the socket pinned to the checked address (no rebinding),
  redirects followed manually and re-checked per hop (max 5), a 5 MB cap on the
  decoded body, and a total deadline. Feed URLs are also checked when saved or
  tested (`lib/search/endpoint.ts`). All other connectors call fixed https
  origins of their providers.
- **Agent recovery.** `POST /api/agent/recover` only touches the caller's
  workspace and never fails an execution younger than 5 minutes.

## Error handling

All errors are normalized to `AppError` with:
- A machine-readable `code` (e.g. `VALIDATION_ERROR`, `RATE_LIMIT_EXCEEDED`)
- A user-safe `message` (never raw provider text)
- An HTTP `status` code
- An `isInternal` flag that forces a generic message for external exposure

There is one `fail()` (`lib/api/response.ts`, re-exported by
`lib/api/handlers.ts`); it always serializes through `errorPayload`, so an
internal error never reaches the client with its own message.

## Extension points

- **Rate limiting**: `src/lib/ai/rate-limit/` defines the `RateLimiter` interface
  with two implementations. `UpstashRateLimiter` (Upstash Redis REST via
  `fetch`, atomic MULTI/EXEC fixed window, hashed keys, fails closed with 503)
  is used whenever `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` are
  set. Otherwise one in-memory limiter per process is used in development; in
  production the AI routes refuse to start unless `RATE_LIMIT_PERSISTENT=true`
  accepts the per-instance limit (startup warning). Sign-in throttling is
  separate and stored in PostgreSQL.
- **AI features**: Domain-specific prompts and business logic belong in
  `src/features/**`, never in `src/lib/openrouter/`.
- **Navigation**: The `Sidebar` is configuration-driven via `NavGroup[]`.
- **Settings**: The settings page uses modular sections; applications can add
  or remove sections without touching shared code.

## Version

Version `0.1.0`. See `CHANGELOG.md` for history.

---

## Part 2 — Planned LGA direction (not yet built)

The following is the intended direction that is **not** yet built. Pieces that
have shipped are documented in Part 1; what remains here is genuinely
outstanding.

### Backend-first principle

Ordinary code does deterministic work (fetching, parsing, normalizing,
deduplicating, filtering, persistence, scheduling, application tracking, cost
calculation). AI is used for semantic matching, requirement interpretation, gap
analysis, explanations, CV/cover-letter tailoring, application questions,
employer research, and adaptive browser interaction. Deterministic filtering
runs before AI reasoning to avoid unnecessary calls.

### Model routing

Selection is implemented in `lib/model-router/resolve.ts` with precedence
**runtime override > agent override > workspace > platform default**. Persistent
per-task configuration exists (`PlatformTaskModelConfig`,
`WorkspaceTaskModelConfig`, `AgentTaskModelConfig`), usage and cost are recorded
per `ExecutionAttempt`/`UsageRecord` (actual / estimated / unknown basis), and
there are no hardcoded fallback models — a missing selection is a clear error.

Access control stays separate from selection: `OPENROUTER_ALLOWED_MODELS` is the
**operator allowlist**; if unset, catalog models are selectable subject to other
provider restrictions.

Still planned for the router:
- Dynamic model discovery from the provider catalog (`client.models.list/get`).
- Capability validation where reliable metadata is available.
- Extensible administrative policy configuration.

### Data model

The data model is implemented (see Part 1 → "Persistence, workspaces and data
model"), including `User`, `Workspace`, `Membership`, `Agent`, the per-task model
configs, `AgentExecution` + `ExecutionAttempt`, and the full job domain.

Still planned:
- `RuntimeTaskOverride` — a per-execution override supplied at run time and not
  stored as permanent configuration.
- Versioned scoring configuration for match assessments (`scoringConfigVersion`
  on `MatchAnalysis`; weights are stored per row but not versioned today).
- A `JobSourceRef` join table so one canonical job can link every source it was
  seen on (today a job carries a single `sourceId`).

### Agent architecture (conceptual, phased)

A thin agent runtime exists today (`lib/agent/runtime.ts`: queue, attempts,
cancellation, recovery) wired to the shared OpenRouter service, together with
execution history (`AgentRun`, `AgentExecution`, `ExecutionAttempt`). The broader
component set — Instruction Manager, Tool Registry, Tool Executor, Workflow
Engine, Context Builder, Memory Manager, Permission Manager — is still planned,
built only as the current stage needs it. No heavyweight agent framework
(LangGraph, Pydantic AI, etc.) is intended; the existing shared service plus a
thin router is preferred.
This baseline is version `0.1.0`. See `CHANGELOG.md` for history.