# Lagomium Job Agent (LGA)

Lagomium Job Agent (LGA) is an intelligent job-search and application platform
built on a reusable, backend-first agent architecture. The first product is a
high-quality job-search agent; the underlying design is intended to support a
configurable agent platform (agents, tools, workflows, per-task model selection,
execution history and cost tracking) in future milestones.

See [Status](#status) for what works today and what is still open.

## Status

_Last updated: 2026-12-07._ Single-user job search app. The core workflow runs
end to end; authentication is the main open gap.

**Working**

- **Persistence:** Prisma + PostgreSQL (Neon in production, Docker locally), all
  data scoped to a workspace through repositories (`src/lib/db/repositories`).
- **Job discovery:** 16 source connectors (Greenhouse, Lever, Ashby,
  Arbetsförmedlingen/JobTech, EURES, Bundesagentur, USAJobs, Adzuna, Remotive,
  RemoteOK, Himalayas, Jobicy, Arbeitnow, RSS and more), normalisation and
  deduplication across sources. Configure and test sources in Settings.
- **CV:** PDF/DOCX import with text extraction, and a Master CV built from an import.
- **Matching:** deterministic fit scoring against the Master CV (no AI key
  needed), with per-criterion breakdown, matched skills, gaps and concerns.
- **Applications:** fit threshold, tailored CV and cover letter preparation,
  Ready to Apply, stage tracking with history, pipeline board, CSV activity report.
- **AI plumbing:** OpenRouter service, per-task model router, agent runtime with
  usage and cost logging. `@openrouter/sdk` may only be imported inside
  `src/lib/openrouter/` (enforced by ESLint).
- **UI:** Home, Jobs, Applications, Pipeline, Discover, CV, Activity and Settings
  follow `design/reference.html` (Inter, 14px base, indigo primary, 12px cards,
  table + detail panel pattern). The demo pages `/agent`, `/workflow` and
  `/playground` were removed.

**Open**

- **Authentication:** the login page and route were removed. Outside production
  every request uses one shared workspace (`LGA_SHARED_WORKSPACE`, default on).
  In production that fallback is disabled and a session is required, but nothing
  issues sessions any more, so a production deployment cannot be signed into.
- Jobs: sorting by score only sorts the current page (`MatchAnalysis` is a list
  relation). "Run discovery" on `/jobs` posts to `/api/discovery/run`, which does
  not exist; start runs from `/discover`.
- Job Preferences page: exclusions and salary are saved but not loaded, so saving
  that page resets them.
- `salaryMin` of 0 serialises to `null` in workspace settings.
- Lint: a few `react-hooks/set-state-in-effect` errors in data-fetching effects
  (Jobs, Activity, DataTable, SplitPane) and a stray `test_git.js`.

## Technology stack

| Area | Technology |
| --- | --- |
| Framework | Next.js 16 App Router |
| Language | TypeScript (strict) |
| Styling | Tailwind CSS v4 (CSS-first `@theme`) |
| UI | Custom components + Radix UI primitives |
| Icons | lucide-react |
| Validation | Zod |
| Forms | React Hook Form + `@hookform/resolvers` |
| Class management | `clsx` + `tailwind-merge` |
| Variants | `class-variance-authority` |
| Theme | `next-themes` (light / dark / system) |
| Toasts | Sonner |
| AI gateway | `@openrouter/sdk` (server-side only) |
| Database | *Planned* — Prisma + PostgreSQL (Neon managed in production, Docker PostgreSQL 16 locally) |
| Testing | Vitest + React Testing Library + Playwright |
| Deployment | Vercel |
| Package manager | npm |

## Installation

```bash
# Clone or use this repository as a GitHub template
git clone https://github.com/your-org/your-app.git
cd your-app

# Install dependencies
npm install

# Copy environment variables
cp .env.example .env
```

## Local development

```bash
npm run dev          # Start the dev server on http://localhost:3000
npm run build        # Production build
npm run start        # Start the production server
npm run lint         # ESLint
npm run typecheck    # TypeScript strict check
npm run test         # Vitest unit + component tests
npm run test:e2e     # Playwright E2E tests
```

## Environment configuration

Copy `.env.example` to `.env` and fill in the values:

| Variable | Required | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_NAME` | No | Application name shown in the UI |
| `NEXT_PUBLIC_APP_URL` | No | Application URL |
| `OPENROUTER_API_KEY` | Yes* | OpenRouter API key (server-side only — never `NEXT_PUBLIC_`) |
| `OPENROUTER_DEFAULT_MODEL` | No | Default model (falls back to `openrouter/auto`) |
| `OPENROUTER_ALLOWED_MODELS` | No | Operator allowlist of model IDs (access policy; unset = provider catalog) |
| `OPENROUTER_SITE_URL` | No | OpenRouter referer metadata |
| `OPENROUTER_APP_NAME` | No | OpenRouter app title metadata |
| `AI_API_ENABLED` | No | Set to `true` to enable AI endpoints |
| `AI_DEMO_ENABLED` | No | Set to `true` to enable the AI Playground |
| `MAX_CHAT_MESSAGE_LENGTH` | No | Max characters per message (default: 4000) |
| `MAX_CHAT_TOKENS` | No | Max output tokens (default: 1024) |
| `OPENROUTER_TIMEOUT_MS` | No | Request timeout in ms (default: 30000) |
| `RATE_LIMIT_MAX` | No | Max requests per window (default: 10) |
| `RATE_LIMIT_WINDOW_MS` | No | Window length in ms (default: 60000) |
| `RATE_LIMIT_PERSISTENT` | No | Must be `true` in production to enable AI |

\* Required only if you enable AI features (`AI_API_ENABLED=true`).

**Never** expose `OPENROUTER_API_KEY` to the browser. It must never be prefixed with
`NEXT_PUBLIC_`.

## OpenRouter setup

1. Get an API key from [OpenRouter](https://openrouter.ai/keys).
2. Add it to your `.env` (or Vercel environment variables) as `OPENROUTER_API_KEY`.
3. Set `OPENROUTER_DEFAULT_MODEL` to a model you want to use by default.
4. Set `OPENROUTER_ALLOWED_MODELS` to a comma-separated operator allowlist
   (see [Model access policy](#model-access-policy-selection-vs-authorization)).
5. Set `AI_API_ENABLED=true` only after configuring a persistent rate limiter
   (see `src/lib/ai/rate-limit`).
6. For the AI Playground, also set `AI_DEMO_ENABLED=true`.

The app currently runs without a database and without an OpenRouter API key:
AI endpoints are disabled by default (`AI_API_ENABLED=false`) and return a
"not configured" response rather than failing the app.

## Model access policy (selection vs. authorization)

Model **selection** (which model a task uses) and **access control** (which
models this deployment may call) are separate concerns.

- `OPENROUTER_ALLOWED_MODELS` is the **operator allowlist** (access policy).
  - If set, only the listed model IDs are allowed; any other model is rejected.
  - If not set, models returned by the provider catalog are selectable, subject
    to other provider restrictions.
- There are **no hardcoded fallback models**. If no allowlist is configured, the
  provider catalog is the source of truth for what is selectable.
- The platform default is **not** forced to belong to a hardcoded selection list.

A selected model that fails the access policy produces a clear error unless an
explicitly configured fallback policy permits another model. This is the initial,
environment-based policy; it is designed to be extended by an administrative
configuration layer later without changing the selection logic.

## Vercel deployment

1. Connect your GitHub repository to [Vercel](https://vercel.com).
2. Configure the environment variables listed above in the Vercel project settings.
3. Add `OPENROUTER_API_KEY` (and any other secrets) as server-side variables.
4. Deploy.

Changes to environment variables require a new deployment to take effect.

Optional: pull environment variables locally with the Vercel CLI:

```bash
vercel env pull .env.local
```

> **Planned, not yet implemented:** production persistence will use Prisma with
> Neon PostgreSQL (pooled `DATABASE_URL` for the app, direct `DIRECT_URL` for
> migrations), with a local PostgreSQL 16 via Docker Compose. See `ARCHITECTURE.md`.

## Testing

```bash
npm run test        # Unit + component tests (Vitest)
npm run test:e2e    # E2E tests (Playwright)
```

The test suite never makes paid AI calls — the OpenRouter client is mocked in
all tests.

Integration suites in `tests/integration` run against `DATABASE_URL` and are
skipped when it is not reachable (CI uses a PostgreSQL 16 service container).
They create and delete their own rows. Prisma loads `.env` on import, so to skip
them locally point `DATABASE_URL` at an unreachable address rather than
unsetting it:

```bash
DATABASE_URL="postgresql://skip@127.0.0.1:1/none" npm run test
```

Tests that call live third-party APIs (the Greenhouse discovery step of the MVP
workflow test) are opt-in: set `RUN_LIVE_TESTS=1`.

## Architecture

The application follows a strict separation of concerns:

- `src/app/` — routing and composition only (Server Components by default)
- `src/components/ui/` — generic, reusable UI primitives (never application logic)
- `src/components/layout/` — AppShell, Sidebar, Header, PageHeader, Section
- `src/components/forms/` — React Hook Form + Zod integrated field components
- `src/components/feedback/` — toast, empty state, error state
- `src/features/` — application-specific functionality (applications, job discovery, CV management, matching, reports, settings)
- `src/hooks/` — reusable client hooks
- `src/lib/` — shared infrastructure (utils, validation, errors, env, openrouter)
- `src/lib/openrouter/` — the **only** module allowed to import `@openrouter/sdk`
- `src/config/` — centralized application configuration
- `src/types/` — shared TypeScript definitions
- `tests/` — unit, component, and E2E tests (never mixed with production code)

**Key rule:** Application UI never talks to OpenRouter directly. Every AI request
flows through the shared, server-side OpenRouter service in `src/lib/openrouter/`,
which owns authentication, model validation, generation limits, streaming,
error normalization, and usage metadata.

`src/lib/model-router/` adds per-task model selection with precedence
runtime-override > agent-override > platform default, explicit (opt-in)
fallbacks, and actual/estimated/unknown cost logging, built on top of this
service. Provider accounts with their own keys get a client from
`createOpenRouterClient()` in `src/lib/openrouter/client.ts`.

## Roadmap

The original milestone plan. M1–M5 are implemented (see [Status](#status));
authentication is the next open item.

- **M1 — Persistence:** Prisma + PostgreSQL (Neon production, Docker PG16
  local), workspace-scoped data model, repository layer, seeded dev user
  (explicitly *not* authentication).
- **M2 — Model router:** dynamic catalog discovery, manual per-task selection,
  platform/agent/runtime precedence, explicit fallbacks, cost logging
  (actual/estimated/unknown via `NUMERIC`).
- **M3 — Agent foundation:** minimal agent config, instruction composition,
  execution lifecycle.
- **M4 — Job discovery:** connector interface + Greenhouse + Lever, normalization
  and deduplication.
- **M5 — Matching:** candidate profiles, job discovery UI, matching pipeline.

Full detail is in `ARCHITECTURE.md`.

## License

MIT