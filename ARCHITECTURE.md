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
| Testing | Vitest + React Testing Library, Playwright |
| Deployment | Vercel |
| Package manager | npm |

There is **no database and no authentication** in the current code. AI endpoints
are disabled by default.

## Folder layout

```
src/
  app/              routing and composition (Server Components by default)
    api/            route handlers (AI chat, classify, status, example)
    layout.tsx      root layout (Inter font, next-themes, toast provider)
    globals.css     design tokens + base styles
    error.tsx       error boundary
    not-found.tsx   404 page
  components/
    ui/             generic primitives (button, input, dialog, …)
    layout/         AppShell, Sidebar, Header, PageHeader, Section
    forms/          RHF + Zod field components
    feedback/       toast, empty state, error state
  features/         dashboard, settings, ai-playground, structured (classify)
  hooks/            reusable client hooks
  lib/
    utils/          cn() class-merging helper
    validation/     Zod parsing helpers
    errors/         AppError model, error codes
    env/            validated server-side environment
    openrouter/     shared AI service layer (client, config, models, errors, service)
    ai/
      rate-limit/   rate-limit interface + in-memory implementation
  config/           centralized application configuration
  types/            shared TypeScript definitions
tests/
  unit/             utility, validation, hook, OpenRouter, rate-limit tests
  components/       component tests (button, dialog, sidebar)
  e2e/              Playwright E2E tests
```

### Rules

1. `app/` handles routing and composition only — no business logic.
2. `components/ui/` is generic; it must never contain application-specific logic.
3. `lib/openrouter/` is the **only** module allowed to import `@openrouter/sdk`.
4. `OPENROUTER_API_KEY` must never appear in a file reachable from the client bundle.
5. Server components by default; client components only for interactivity.
6. Every AI request is model-validated and rate limited. (The initial access
   policy is `OPENROUTER_ALLOWED_MODELS` when configured; otherwise the provider
   catalog is the source of truth for what is selectable — see Part 2.)
7. There is no database, authentication, payments, CMS, state management, or
   analytics in the current build. These are planned extensions (Part 2).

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

## Error handling

All errors are normalized to `AppError` with:
- A machine-readable `code` (e.g. `VALIDATION_ERROR`, `RATE_LIMIT_EXCEEDED`)
- A user-safe `message` (never raw provider text)
- An HTTP `status` code
- An `isInternal` flag that forces a generic message for external exposure

## Extension points

- **Rate limiting**: `src/lib/ai/rate-limit/` defines the `RateLimiter` interface.
  The in-memory implementation is for development/tests only. Production requires
  a persistent implementation (Redis, Upstash, etc.) injected through the factory.
- **AI features**: Domain-specific prompts and business logic belong in
  `src/features/**`, never in `src/lib/openrouter/`.
- **Navigation**: The `Sidebar` is configuration-driven via `NavGroup[]`.
- **Settings**: The settings page uses modular sections; applications can add
  or remove sections without touching shared code.

## Version

---

## Part 2 — Planned LGA direction (NOT implemented in M0)

The following is the intended direction for LGA. It is documentation only at this
stage; none of it exists in the current codebase.

### Backend-first principle

Ordinary code does deterministic work (fetching, parsing, normalizing,
deduplicating, filtering, persistence, scheduling, application tracking, cost
calculation). AI is used for semantic matching, requirement interpretation, gap
analysis, explanations, CV/cover-letter tailoring, application questions,
employer research, and adaptive browser interaction. Deterministic filtering
runs before AI reasoning to avoid unnecessary calls.

### Model routing (replaces reliance on a hardcoded model list)

A reusable model router will provide, per task:
- Dynamic model discovery from the provider catalog (`client.models.list/get`).
- Manual selection per task, plus platform defaults and agent-level overrides.
- Precedence: **runtime override > agent override > platform default**.
- Explicit, opt-in fallback policies; explicit selections are never silently
  replaced. A selected model failing the access policy produces a clear error
  unless a configured fallback permits another model.
- Capability validation only where reliable metadata is available.
- Actual model, token usage, and cost logging with three cost states: actual
  (provider-reported), estimated (catalog pricing × usage), and unknown.
- Persistent per-task configuration in the database (see data model).

Access control stays separate from selection: `OPENROUTER_ALLOWED_MODELS` is the
initial **operator allowlist**; if unset, catalog models are selectable subject
to other provider restrictions. The policy interface will be extensible for
future administrative configuration. There are no hardcoded fallback models.

### Data model (planned)

- `User`, `Workspace`, `Membership` (role) — all user-owned data scoped by
  `workspaceId`. A seeded local dev user/workspace is a bootstrap, **not**
  authentication or authorization.
- `Agent` — reusable agent configuration (instructions, status).
- `PlatformTaskModelConfig` — one platform default per task.
- `AgentTaskModelConfig` — optional per-agent, per-task override.
- `RuntimeTaskOverride` — per-execution override supplied at run time, not stored
  as permanent configuration.
- `AgentExecution` (and per-attempt records) — status, requested model, actual
  model, token counts, `NUMERIC` cost with an actual/estimated/unknown basis,
  fallback flags, and enough detail to reconstruct every attempt (including
  fallbacks). Cost is stored with `NUMERIC`/Prisma `Decimal` to avoid
  floating-point accumulation; provider pricing is preserved as strings.
- Job-related tables (canonical `JobListing`, sources, matching, documents,
  applications) belong to the job-connector milestone and are **not** created now.

Persistence uses Prisma with PostgreSQL: Neon managed in production (pooled
`DATABASE_URL` for the app, direct `DIRECT_URL` for migrations), Docker Compose
with PostgreSQL 16 locally. Migrations via Prisma Migrate (`migrate dev` local,
`migrate deploy` in build/prod) with `prisma generate` in the build.

### Agent architecture (conceptual, phased)

Agent Manager, Agent Runtime, Model Router, Instruction Manager, Tool Registry,
Tool Executor, Workflow Engine, Context Builder, Memory Manager, Permission
Manager, and Execution History are the intended components. Only what the current
stage needs will be built: a small, well-defined runtime wired to the existing
OpenRouter service. No heavyweight agent framework (LangGraph, Pydantic AI, etc.)
is intended; the existing shared service plus a thin router is preferred.
This template baseline is version `0.1.0`. See `CHANGELOG.md` for history.