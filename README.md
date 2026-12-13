# Lagomium Job Agent (LGA)

Lagomium Job Agent (LGA) is an intelligent job-search and application platform
built on a reusable, backend-first agent architecture. The first product is a
high-quality job-search agent; the underlying design is intended to support a
configurable agent platform (agents, tools, workflows, per-task model selection,
execution history and cost tracking) in future milestones.

See [Status and next steps](#status-and-next-steps) for what works today and what is still open.

## Status and next steps

**Status (2026-12-08):** Ready to ship, not deployed yet — a single-user job
search app whose core workflow runs end to end; production requires sign-in, and
the unit suite passes (730 tests; the database suites skip without a database).
Vercel is not connected to the GitHub repo yet, and no production user has a
password yet. The features ported from the archived job apps were pushed to
`main` on 2026-12-08.

**Next steps**, in order:
1. Check that CI passed on GitHub for the 2026-12-08 push to `main` (owner).
2. Import `Mosijabb/LGA` in Vercel and set the Production and Preview env vars
   before the first deploy: `DATABASE_URL`, `DIRECT_URL` (Neon, not the local
   `localhost:5433` values), `LGA_SESSION_SECRET` and `LGA_ENCRYPTION_KEY` (the
   same key as the local `.env`). Production refuses to boot without them
   (owner; SHIP_CHECKLIST.md §1).
3. Connect a Vercel Blob store (sets `BLOB_READ_WRITE_TOKEN`), or CV import is
   unavailable (owner).
4. Create your sign-in account in the Neon database with `npm run user:create`
   (owner; exact command in SHIP_CHECKLIST.md §2.5). Nobody can sign in until then.
5. Deploy and run the post-deploy checks in SHIP_CHECKLIST.md. Then add a
   Teamtailor or SmartRecruiters source and a Science/Nature Careers source, run
   Discover, and re-assess saved jobs so their scores include the new
   hard-requirement gates (owner; TODO_AND_NOTES.md → Consolidation).
6. Decide on the leftover test data in Neon (315 users, 532 workspaces; take a
   snapshot first) and consider a separate Neon branch for local development,
   which today shares the production database (owner).
7. Before setting `AI_API_ENABLED=true`: Upstash Redis env vars and a credit
   limit on the OpenRouter key (owner).

Details: [SHIP_CHECKLIST.md](SHIP_CHECKLIST.md) · [TODO_AND_NOTES.md](TODO_AND_NOTES.md) · [AUDIT_REPORT.md](AUDIT_REPORT.md)

**Working**

- **Sign-in:** email and password, server-side sessions (httpOnly cookie, hashed
  tokens, 7-day expiry), throttled against brute force (per account and per IP,
  stored in the database so it holds across serverless instances). No public
  sign-up: create accounts with `npm run user:create` (see Deployment).
- **Persistence:** Prisma + PostgreSQL (Neon in production, Docker locally), all
  data scoped to a workspace through repositories (`src/lib/db/repositories`).
- **Job discovery:** 23 source connectors: company boards (Greenhouse, Lever,
  Ashby, Teamtailor, Workable, SmartRecruiters), Swedish and EU public services
  (Arbetsförmedlingen/JobTech, EURES, Bundesagentur), research boards (Science
  Careers, Nature Careers), remote boards (Remotive, RemoteOK, Himalayas,
  Jobicy), aggregators (Arbeitnow, Adzuna, JSearch, Reed, USAJobs) and any
  RSS/Atom feed. One listing per job across sources (city-alias aware).
  Configure and test sources in Settings.
- **CV:** PDF/DOCX import with text extraction, and a Master CV built from an import.
- **Matching:** deterministic fit scoring against the Master CV (no AI key
  needed), with per-criterion breakdown, matched skills, gaps and concerns.
  Unmet hard requirements (required language, software role, PhD, entry level)
  cap or lower the score; an interview-chance estimate sits beside it.
- **Applications:** fit threshold, tailored CV and cover letter preparation
  with automatic checks (facts against the Master CV, prohibited phrases),
  PDF and Markdown download, Ready to Apply, stage tracking with history,
  pipeline board, activity log and CSV report.

The rules behind discovery, matching and documents, and which earlier app
each came from: [docs/DOMAIN_RULES.md](docs/DOMAIN_RULES.md).
- **AI plumbing:** OpenRouter service, per-task model router, agent runtime with
  usage and cost logging. AI endpoints require a signed-in workspace.
  `@openrouter/sdk` may only be imported inside `src/lib/openrouter/` (ESLint).
- **UI:** every page follows `design/reference.html` (Inter, 14px base, indigo
  primary, 12px cards, table + detail panel), works on phones, light and dark.

**Known limits**

- Exclusions apply to discovery (matching jobs are skipped) and to automatic
  preparation; jobs saved before an exclusion was added keep their score with
  a warning. The salary range feeds the fit score; it is not sent to sources
  as a filter (most postings have no salary).
- Listings only record whether a job is remote (or that the source did not
  say), so the Jobs filter offers Remote / Not remote / Not specified, and
  Discover can only ask sources for remote jobs. A Hybrid/On-site preference
  is used by matching, not as a filter.
- `/matches` redirects to Jobs and `/job-sources` to Settings → Job sources.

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
| Database | Prisma 6 + PostgreSQL (Neon in production, Docker PostgreSQL 16 locally) |
| Rate limiting | Upstash Redis REST (production), in-memory (development) |
| Testing | Vitest + React Testing Library + Playwright |
| Deployment | Vercel |
| Package manager | npm |

## Installation

Full setup from a fresh clone, including services and deploy: [SETUP.md](SETUP.md)

Prerequisites: Node 24.x (`package.json` `engines`; `.nvmrc` pins 24.18.0), npm,
and Docker for the local PostgreSQL 16 database.

```bash
git clone git@github.com:Mosijabb/LGA.git
cd LGA

# Install dependencies
npm install

# Copy environment variables (the defaults point at the Docker database on port 5433)
cp .env.example .env

# Local database: start PostgreSQL 16, apply the migrations, generate the Prisma client
docker compose up -d
npm run db:deploy
npm run db:generate

npm run dev          # http://localhost:3000
```

- No account or seed is needed locally: requests without a session use a shared
  workspace that is created on the first request (`LGA_SHARED_WORKSPACE`, on by
  default outside production). `SEED_DEV=true npm run db:seed` optionally adds a
  marked dev user and workspace.
- `LGA_ENCRYPTION_KEY` (`openssl rand -base64 32`) is only needed locally to save
  job-source API keys. `OPENROUTER_API_KEY` is only needed for AI features, which
  are off by default (`AI_API_ENABLED=false`).
- **Check `DATABASE_URL` and `DIRECT_URL` before any database command or test
  run.** If your `.env` points at Neon (the owner's does: local development
  shares the production database), migrations, `user:create` and the integration
  tests hit production. Export local values first. Use `db:deploy`, not
  `db:migrate` (`prisma migrate dev`), against any database you care about.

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

The server validates its environment once at startup (`src/instrumentation.ts`
→ `src/lib/env/validate.ts`). In production a missing or malformed required
variable stops the server with a list of variable names (never values).
`SHIP_CHECKLIST.md` lists every production variable and how to generate it.

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes (production) | Pooled PostgreSQL URL used by the app |
| `DIRECT_URL` | For migrations | Direct (non-pooled) URL used by `prisma migrate deploy` |
| `LGA_SESSION_SECRET` | Yes (production) | ≥ 32 chars, `openssl rand -hex 32` |
| `LGA_ENCRYPTION_KEY` | Yes (production) | ≥ 32 chars, `openssl rand -base64 32`; must differ from the session secret |
| `BLOB_READ_WRITE_TOKEN` | For CV import on Vercel | Vercel Blob store token |
| `LGA_STORAGE_DRIVER` | No | `blob` or `fs` (fs is refused on Vercel) |
| `LGA_SHARED_WORKSPACE` | No | Open-access mode outside production (default on); ignored in production |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | For AI in production | Shared rate limiter (set both) |
| `NEXT_PUBLIC_APP_NAME` | No | Application name shown in the UI |
| `NEXT_PUBLIC_APP_URL` | No | Application URL |
| `OPENROUTER_API_KEY` | Yes* | OpenRouter API key (server-side only — never `NEXT_PUBLIC_`) |
| `OPENROUTER_DEFAULT_MODEL` | When AI is on | Default model; must be in `OPENROUTER_ALLOWED_MODELS` (startup validation fails otherwise) |
| `OPENROUTER_ALLOWED_MODELS` | When AI is on | Operator allowlist of model IDs, comma-separated (access policy) |
| `OPENROUTER_SITE_URL` | No | OpenRouter referer metadata |
| `OPENROUTER_APP_NAME` | No | OpenRouter app title metadata |
| `AI_API_ENABLED` | No | Set to `true` to enable AI endpoints |
| `AI_DEMO_ENABLED` | No | Set to `true` to enable the AI Playground |
| `MAX_CHAT_MESSAGE_LENGTH` | No | Max characters per message (default: 4000) |
| `MAX_CHAT_TOKENS` | No | Max output tokens (default: 1024) |
| `OPENROUTER_TIMEOUT_MS` | No | Request timeout in ms (default: 30000) |
| `RATE_LIMIT_MAX` | No | Max requests per window (default: 10) |
| `RATE_LIMIT_WINDOW_MS` | No | Window length in ms (default: 60000) |
| `RATE_LIMIT_PERSISTENT` | No | Production without Upstash: `true` accepts a per-instance in-memory AI limit (warning at startup) |

\* Required only if you enable AI features (`AI_API_ENABLED=true`).

`.env.example` also has: `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` /
`POSTGRES_PORT` (the local Docker database), `SEED_DEV` and `LGA_DEV_USER_EMAIL`
(dev seed), `LGA_UPLOAD_ROOT` and `LGA_CV_MAX_UPLOAD_BYTES` (CV storage),
`RATE_LIMIT_PREFIX`, and the test-only `E2E_BASE_URL`, `E2E_PORT`,
`RUN_LIVE_TESTS` and `OPENROUTER_MOCK`.

**Never** expose `OPENROUTER_API_KEY` to the browser. It must never be prefixed with
`NEXT_PUBLIC_`.

## OpenRouter setup

1. Get an API key from [OpenRouter](https://openrouter.ai/keys).
2. Add it to your `.env` (or Vercel environment variables) as `OPENROUTER_API_KEY`.
3. Set `OPENROUTER_DEFAULT_MODEL` to a model you want to use by default.
4. Set `OPENROUTER_ALLOWED_MODELS` to a comma-separated operator allowlist
   (see [Model access policy](#model-access-policy-selection-vs-authorization)).
5. Set `AI_API_ENABLED=true` only after setting `UPSTASH_REDIS_REST_URL` and
   `UPSTASH_REDIS_REST_TOKEN` (shared rate limiter, see `src/lib/ai/rate-limit`).
6. For the AI Playground, also set `AI_DEMO_ENABLED=true`.

The app runs without an OpenRouter API key (it needs PostgreSQL):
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

## Deployment (Vercel)

1. **Database.** Create a Neon PostgreSQL database. Set `DATABASE_URL` (pooled)
   and `DIRECT_URL` (direct) and apply migrations from your machine:
   `npm run db:deploy` (with `DATABASE_URL`/`DIRECT_URL` exported for Neon).
   The Vercel build does **not** run migrations; repeat this before every deploy
   that adds a file under `prisma/migrations` (see `SHIP_CHECKLIST.md`).
2. **Secrets** (Vercel project, Production environment, server-side):
   - `LGA_SESSION_SECRET` (`openssl rand -hex 32`) — required for sign-in.
   - `LGA_ENCRYPTION_KEY` (`openssl rand -base64 32`) — encrypts job-source keys.
   - `BLOB_READ_WRITE_TOKEN` — connect a Vercel Blob store for CV uploads.
   - `OPENROUTER_API_KEY` and the `OPENROUTER_*` model settings, only if you use AI features.
3. **Account.** There is no sign-up page. Create your account against the
   production database:

   ```bash
   DATABASE_URL="<neon url>" npm run user:create -- --email you@example.com --name "Your Name"
   ```

   The script shows the target database and asks before writing; the password
   is prompted without echo (min. 12 characters). Add `--shared` to also join the
   "Shared Workspace" that local open-access mode uses, so data collected there
   is visible after you sign in. Running it again resets the password and signs
   out existing sessions.
4. **Deploy.** Connect the repository in Vercel and deploy. Changes to
   environment variables need a new deployment.
5. **Check.** Open the site: you should land on `/login`, sign in, and get back
   to the page you asked for.

Locally, requests without a session use a shared workspace (open-access mode,
`LGA_SHARED_WORKSPACE`, default on outside production). Set
`LGA_SHARED_WORKSPACE=false` to try the sign-in flow locally.

## Testing

```bash
npm run test        # Unit + component tests (Vitest)
npm run test:e2e    # E2E tests (Playwright)
```

The test suite never makes paid AI calls — the OpenRouter client is mocked in
all tests.

Integration suites in `tests/integration` run only against a `DATABASE_URL` set
**in the shell** and are skipped otherwise (CI uses a PostgreSQL 16 service
container). `vitest.config.ts` blanks `DATABASE_URL`, `DIRECT_URL` and
`DATABASE_URL_UNPOOLED` when they come only from `.env`. Without that, the
suites would write to whatever database `.env` points at, because Prisma loads
`.env` on import. They create and delete their own rows. To run them, name a
throwaway database explicitly (see SETUP.md):

```bash
DATABASE_URL="postgresql://lga:lga@127.0.0.1:55439/lga" npx vitest run tests/integration
```

Tests that call live third-party APIs (the Greenhouse discovery step of the MVP
workflow test) are opt-in: set `RUN_LIVE_TESTS=1`.

E2E tests run against `E2E_BASE_URL` or a server Playwright starts. They
include an axe-core accessibility pass (`tests/e2e/a11y.spec.ts`, WCAG 2.1
A/AA) over the main pages in light and dark mode; serious or critical
violations fail the run. When sign-in
is required (production builds, as in CI) the app-shell tests sign in with
`E2E_EMAIL` / `E2E_PASSWORD` and are skipped without them; the smoke test then
checks the sign-in page.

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

The original milestone plan. M1–M5 are implemented (see [Status and next steps](#status-and-next-steps)).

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