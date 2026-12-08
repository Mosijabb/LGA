# LGA (Lagomium Job Agent) setup

This sets up LGA (Next.js 16, Prisma, PostgreSQL) from a fresh clone: about 15 minutes for
a local install with a Docker database, and about 45 minutes for a first production
deploy on Vercel with Neon.

## 1. Prerequisites

| Tool or account | Version | Required? |
| --- | --- | --- |
| Node.js | 24.x (`package.json` `engines`; `.nvmrc` pins 24.18.0) | Required |
| npm | the one bundled with Node 24 | Required |
| git, openssl | any | Required |
| Docker with Compose | any recent | Required for the local database (PostgreSQL 16 via `docker-compose.yml`) |
| Playwright Chromium (`npx playwright install chromium`) | matches `@playwright/test` | Optional: only for the e2e tests |
| Neon account (PostgreSQL) | n/a | Required in production |
| Vercel account | n/a | Required in production |
| Vercel Blob store | n/a | Required in production for CV import |
| Upstash Redis (REST API) | n/a | Only to switch AI features on in production |
| OpenRouter account and API key | n/a | Only for AI features (off by default) |

Matching, discovery, documents and sign-in work without any AI key.

## 2. Get the code

```bash
git clone git@github.com:Mosijabb/LGA.git
cd LGA                # default branch: main
```

## 3. Install

```bash
npm ci
```

## 4. Configuration

```bash
cp .env.example .env
```

The `.env.example` defaults point at the local Docker database and need no changes to run
locally. In production the values go in Vercel → Project → Settings → Environment
Variables, for **Production and Preview** (Preview deployments also run in production
mode). The server validates them at startup (`src/instrumentation.ts` →
`src/lib/env/validate.ts`): in production an error stops the app and the log names the
variable, never the value.

| Variable | Required? | What it is | How to get or generate | Where |
| --- | --- | --- | --- | --- |
| `DATABASE_URL` | Required | PostgreSQL URL used by the app | Local: the `.env.example` value. Neon: Connection details → **pooled** string | `.env`, Vercel |
| `DIRECT_URL` | Required for migrations | Direct (non-pooled) URL for `prisma migrate deploy` | Local: the `.env.example` value. Neon: the **direct** string | `.env`, Vercel |
| `LGA_SESSION_SECRET` | Required in production (and for sign-in locally) | Session cookie secret, at least 32 characters | `openssl rand -hex 32` | `.env`, Vercel |
| `LGA_ENCRYPTION_KEY` | Required in production; locally only to save job-source keys | Encrypts job-source and provider API keys; at least 32 characters, different from the session secret | `openssl rand -base64 32`. Keep it once set: changing it makes stored keys unreadable. | `.env`, Vercel |
| `BLOB_READ_WRITE_TOKEN` | Required on Vercel for CV import | Vercel Blob token (`LGA_READ_WRITE_TOKEN` is also accepted) | Vercel → Storage → Blob store → connect to the project (injected) | Vercel |
| `LGA_STORAGE_DRIVER` | Optional | `blob` or `fs`; `fs` is refused on Vercel | leave unset (blob with a token, otherwise fs outside production) | `.env` |
| `LGA_UPLOAD_ROOT` | Optional | Folder for the `fs` driver | default `.lga/uploads` | `.env` |
| `LGA_CV_MAX_UPLOAD_BYTES` | Optional | Max CV upload size (Vercel caps bodies at about 4.5 MB) | default `10485760` | `.env`, Vercel |
| `LGA_SHARED_WORKSPACE` | Optional, local only | Open-access mode outside production (default on); ignored in production | `false` to require sign-in locally | `.env` |
| `AI_API_ENABLED` | Optional | Turns the AI endpoints on | default `false` | `.env`, Vercel |
| `AI_DEMO_ENABLED` | Optional | Turns the AI Playground on | default `false` | `.env`, Vercel |
| `OPENROUTER_API_KEY` | Required when AI is on | Server-only OpenRouter key | https://openrouter.ai/keys; set a credit limit | `.env`, Vercel |
| `OPENROUTER_DEFAULT_MODEL`, `OPENROUTER_ALLOWED_MODELS` | Required when AI is on | Default model and comma-separated allowlist; the default must be in the list | e.g. `openrouter/free` | `.env`, Vercel |
| `OPENROUTER_SITE_URL`, `OPENROUTER_APP_NAME` | Optional | OpenRouter attribution metadata | app URL and name | `.env`, Vercel |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Required before AI is on in production | Shared rate limiter; set both | Upstash console → Redis database → REST API | Vercel |
| `RATE_LIMIT_PERSISTENT` | Optional | `true` accepts a per-instance in-memory AI limit without Upstash (startup warning) | leave unset | Vercel |
| `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_PREFIX` | Optional | AI rate-limit budget and key prefix | defaults 10, 60000, `ai` | `.env`, Vercel |
| `MAX_CHAT_MESSAGE_LENGTH`, `MAX_CHAT_TOKENS`, `OPENROUTER_TIMEOUT_MS` | Optional | Generation limits | defaults 4000, 1024, 30000 | `.env`, Vercel |
| `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_APP_URL` | Optional | Public app name and URL (build-time) | your values | `.env`, Vercel |
| `LOG_LEVEL` | Optional | `debug`, `info`, `warn` or `error` | default `info` | `.env`, Vercel |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT` | Local only | Docker database credentials and host port (default 5433) | `.env.example` values (local, not secrets) | `.env` |
| `SEED_DEV`, `LGA_DEV_USER_EMAIL` | Local only | Enable the optional dev seed and its email | `SEED_DEV=true` | `.env` |
| `E2E_BASE_URL`, `E2E_PORT`, `E2E_EMAIL`, `E2E_PASSWORD`, `RUN_LIVE_TESTS`, `OPENROUTER_MOCK` | Tests only | Playwright target and sign-in, opt-in live-API tests, canned AI replies | see step 7 | shell |

Never set in production: `OPENROUTER_MOCK` (startup error), `LGA_SHARED_WORKSPACE`,
`LGA_SEED_DEV`, `LGA_STORAGE_DRIVER=fs`, or any `NEXT_PUBLIC_*` name that looks like a key,
secret, token or password (startup error).

## 5. External services

Only needed for production. In order:

1. **Neon:** create a project in region `aws-eu-central-1` (the Vercel functions run in
   `fra1`, set in `vercel.json`). Copy the pooled and the direct connection strings.
2. **Migrations on Neon:** the Vercel build does not run them. In your terminal, export
   the URLs explicitly (Prisma also reads `.env`, and an exported variable wins):
   ```bash
   export DATABASE_URL="<neon DIRECT url>" DIRECT_URL="<neon DIRECT url>"
   npx prisma migrate status     # lists the migrations not yet applied
   npm run db:deploy             # prisma migrate deploy
   npx prisma migrate status     # expect: "Database schema is up to date"
   ```
   For later migrations, try them on a Neon branch first (SHIP_CHECKLIST.md section 3).
3. **Vercel project:** import `Mosijabb/LGA` in the Vercel dashboard (Framework:
   Next.js). Set the env vars (step 4) **before** the first deploy, with `DATABASE_URL`
   = the pooled string.
4. **Vercel Blob:** Vercel → Storage → create a Blob store and connect it to the project.
   This sets `BLOB_READ_WRITE_TOKEN`.
5. **First account:** there is no sign-up page. With the URLs still exported from step 2:
   ```bash
   npm run user:create -- --email you@example.com --name "Your Name"
   ```
   It shows the target database and asks before writing, and prompts for the password
   (at least 12 characters) without echo. Add `--shared` to also join the "Shared
   Workspace" used by local open-access mode, if local and production share the
   database. Running it again resets the password.
6. **Optional, AI:** create an Upstash Redis database near `fra1` and set the two
   `UPSTASH_REDIS_REST_*` variables, set the OpenRouter variables and a credit limit on
   the key, then `AI_API_ENABLED=true`.

## 6. Run locally

```bash
docker compose up -d          # PostgreSQL 16 on localhost:5433 (waits until healthy)
npm run db:deploy             # apply prisma/migrations
npm run db:generate           # Prisma client
npm run dev                   # http://localhost:3000
```

First run: nothing else is required. Requests without a session use a shared workspace
that is created on the first request (open-access mode). Optional:

- `SEED_DEV=true npm run db:seed` adds a marked dev user and workspace.
- To try sign-in locally: set `LGA_SHARED_WORKSPACE=false` and `LGA_SESSION_SECRET` in
  `.env`, then `npm run user:create -- --email you@example.com` against the local
  database.
- `npm run db:studio` opens Prisma Studio on the database in `DATABASE_URL`.
- `docker compose down` stops the database and keeps its data; `down -v` deletes it.

## 7. Verify

Always export a throwaway database URL first, so nothing reaches Neon:

```bash
export DATABASE_URL="postgresql://skip@127.0.0.1:1/none" DIRECT_URL="$DATABASE_URL"
npx tsc --noEmit              # passing: no output, exit code 0
npm run lint                  # passing: no problems reported
npx vitest run                # passing: all tests pass, database suites skipped (730 passed, 50 skipped on 2026-12-08)
npm run build                 # passing: prisma generate, then a route table with no errors
```

Integration and e2e tests against a throwaway PostgreSQL (not your `.env` database):

```bash
docker run -d --name lga-verify -e POSTGRES_USER=lga -e POSTGRES_PASSWORD=lga \
  -e POSTGRES_DB=lga -p 127.0.0.1:55439:5432 postgres:16-alpine
export DATABASE_URL="postgresql://lga:lga@127.0.0.1:55439/lga" DIRECT_URL="$DATABASE_URL"
npx prisma migrate deploy
npx vitest run tests/integration
LGA_NEW_PASSWORD=e2e-password-123 npm run user:create -- --email e2e@lagomium.local --yes
export LGA_SESSION_SECRET=$(openssl rand -hex 32) LGA_ENCRYPTION_KEY=$(openssl rand -base64 32)
npm run build && PORT=3101 npm run start &
npx playwright install chromium   # once
E2E_BASE_URL=http://127.0.0.1:3101 E2E_EMAIL=e2e@lagomium.local E2E_PASSWORD=e2e-password-123 npx playwright test
# afterwards: stop the server, then docker rm -f lga-verify
```

Passing: all integration tests pass (one live-API test is skipped unless
`RUN_LIVE_TESTS=1`), and Playwright reports no failures (some tests are skipped by
design), including the axe accessibility pass. CI (`.github/workflows/ci.yml`) runs lint,
typecheck, tests, build, migrations on a fresh PostgreSQL 16, integration and e2e on every
push to `main` and on pull requests.

## 8. Deploy to production

The details, rollback and the current production state are in
[SHIP_CHECKLIST.md](SHIP_CHECKLIST.md). From zero:

1. Neon project and migrations (step 5.1 and 5.2).
2. Vercel project with the env vars for Production and Preview (step 5.3).
3. Vercel Blob store (step 5.4).
4. Deploy: push `main` (Vercel deploys it) or deploy from the dashboard. Env var changes
   need a new deployment.
5. Create your account (step 5.5).
6. Check: open the site, you land on `/login`, sign in, and Home loads. Check the Vercel
   function logs for `Environment warnings` at cold start.
7. Before every later deploy that adds a folder under `prisma/migrations`, run
   `npm run db:deploy` against Neon first (step 5.2).

## 9. Troubleshooting

- **Tests, migrations or `user:create` touched production:** your `.env` points at Neon,
  and Prisma loads `.env` on its own. Always export `DATABASE_URL` and `DIRECT_URL`
  first, as in steps 5 and 7. Use `npm run db:deploy`, never `db:migrate`
  (`prisma migrate dev`) or `db push`, against a database you care about.
- **Upstash added from the Vercel Marketplace, but AI routes still return 503:** the
  Marketplace sets `KV_REST_API_URL` / `KV_REST_API_TOKEN`, and LGA reads only
  `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`. Copy the values into those names.
- **The production app does not start and the log lists variables:** a required variable
  is missing or invalid, for example `LGA_SESSION_SECRET` shorter than 32 characters, the
  same value as `LGA_ENCRYPTION_KEY`, or `AI_API_ENABLED=true` without
  `OPENROUTER_DEFAULT_MODEL` and `OPENROUTER_ALLOWED_MODELS`.
- **Saved job-source API keys can no longer be read:** `LGA_ENCRYPTION_KEY` changed. Use
  the original key (local and production share it when they share the database).
- **CV upload fails on Vercel for large files:** Vercel rejects request bodies above
  about 4.5 MB, whatever `LGA_CV_MAX_UPLOAD_BYTES` says.
- **CV import is unavailable on Vercel:** no Blob store is connected, or
  `LGA_STORAGE_DRIVER=fs` is set (refused there).
- **Port 5433 is already in use:** set `POSTGRES_PORT` in `.env` and change the port in
  `DATABASE_URL` and `DIRECT_URL` to match.
- **Build warning about `package.json#prisma` being deprecated:** known and harmless; it
  waits for the Prisma 7 upgrade.
