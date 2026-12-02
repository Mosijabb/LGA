# ARCHITECTURE.md

## Fixed stack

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

## Folder layout

```
src/
  app/              routing and composition (Server Components by default)
    (public)/       public routes (landing, AI demo)
    (dashboard)/    authenticated routes (dashboard, settings, playground)
    api/            route handlers (AI chat, example)
    layout.tsx      root layout (Inter font, next-themes, toast provider)
    globals.css     design tokens + base styles
    error.tsx       error boundary
    not-found.tsx   404 page
  components/
    ui/             generic primitives (button, input, dialog, …)
    layout/         AppShell, Sidebar, Header, PageHeader, Section
    forms/          RHF + Zod field components
    feedback/       toast, empty state, error state
  features/         dashboard, settings, ai-playground
  hooks/            useDebounce, useDisclosure, useClickOutside, useMediaQuery, useActiveStep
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

## Rules

1. `app/` handles routing and composition only — no business logic.
2. `components/ui/` is generic; it must never contain application-specific logic.
3. `lib/openrouter/` is the **only** module allowed to import `@openrouter/sdk`.
4. `OPENROUTER_API_KEY` must never appear in a file reachable from the client bundle.
5. Server components by default; client components only for interactivity.
6. Every AI request is model-validated against the server-side allowlist and rate limited.
7. No database, authentication, payments, CMS, state management, or analytics —
   these are optional extensions.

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
- Model allowlist validation (browser-submitted model IDs are rejected server-side)
- Generation limits (max tokens, message length, timeout)
- Streaming (via `app/api/ai/chat/route.ts` with SSE)
- Error normalization (provider errors → safe `AppError` instances)
- Usage metadata (token counts from provider responses)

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

This template is version `1.0.0`. See `CHANGELOG.md` for the release history.