# MosiTemplate — Reusable Next.js SaaS Starter

`mosi-template` is a reusable foundation for multiple independent SaaS and web applications,
built for Vercel with a server-side OpenRouter AI integration layer.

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
| `OPENROUTER_ALLOWED_MODELS` | No | Comma-separated model allowlist |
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
4. Set `OPENROUTER_ALLOWED_MODELS` to a comma-separated list of allowed models.
5. Set `AI_API_ENABLED=true` only after configuring a persistent rate limiter
   (see `src/lib/ai/rate-limit`).
6. For the AI Playground, also set `AI_DEMO_ENABLED=true`.

The template does not hardcode any model. All model IDs are configurable through
environment variables and validated server-side against the allowlist.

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

## Testing

```bash
npm run test        # Unit + component tests (Vitest)
npm run test:e2e    # E2E tests (Playwright)
```

The test suite never makes paid AI calls — the OpenRouter client is mocked in
all tests.

## Creating a new application from this template

1. Create a new GitHub repository from this template.
2. Configure the new Vercel project with its own environment variables.
3. Add application-specific pages, features, and components under `src/app/`
   and `src/features/`.
4. Reuse the shared UI components, layout system, and OpenRouter service layer.
5. Deploy through Vercel.

## Architecture

The template follows a strict separation of concerns:

- `src/app/` — routing and composition only (Server Components by default)
- `src/components/ui/` — generic, reusable UI primitives (never application logic)
- `src/components/layout/` — AppShell, Sidebar, Header, PageHeader, Section
- `src/components/forms/` — React Hook Form + Zod integrated field components
- `src/components/feedback/` — toast, empty state, error state
- `src/features/` — application-specific functionality (dashboard, settings, ai-playground)
- `src/hooks/` — reusable client hooks
- `src/lib/` — shared infrastructure (utils, validation, errors, env, openrouter)
- `src/lib/openrouter/` — the **only** module allowed to import `@openrouter/sdk`
- `src/config/` — centralized application configuration
- `src/types/` — shared TypeScript definitions
- `tests/` — unit, component, and E2E tests (never mixed with production code)

**Key rule:** Application UI never talks to OpenRouter directly. Every AI request
flows through the shared, server-side OpenRouter service in `src/lib/openrouter/`,
which owns authentication, model allowlisting, generation limits, streaming,
error normalization, and usage metadata.

## License

MIT