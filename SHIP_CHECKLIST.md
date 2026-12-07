# SHIP_CHECKLIST.md — LGA (Lagomium Job Agent)

Last updated 2026-12-07. Everything in the code is done and verified locally
(see "Pre-deploy verification"). The items marked **BLOCKED** need the owner:
they touch Neon, Vercel or Upstash dashboards, real credentials or a deploy,
which the remediation work was not allowed to do.

## 1. Required environment variables (Vercel → Project → Settings → Environment Variables)

The server validates these at startup (`src/instrumentation.ts` →
`src/lib/env/validate.ts`). In production (`NODE_ENV=production` or
`VERCEL_ENV=production`) any **error** stops the server and logs the variable
names (never values); the server then answers every request with an error
instead of running half-configured. Preview deployments run with `NODE_ENV=production` too,
so set the variables for **Production and Preview**.

| Variable | Required | How to get / generate |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Neon → Connection details → **pooled** connection string (`postgresql://…-pooler…/…?sslmode=require`) |
| `DIRECT_URL` | Yes for migrations (warning if missing) | Neon → Connection details → **direct** (non-pooled) string |
| `LGA_SESSION_SECRET` | Yes, ≥ 32 chars | `openssl rand -hex 32` |
| `LGA_ENCRYPTION_KEY` | Yes, ≥ 32 chars, ≠ session secret | `openssl rand -base64 32` (keep the existing value if one is already set: changing it makes stored source/provider keys unreadable) |
| `BLOB_READ_WRITE_TOKEN` | Yes for CV import (warning if missing) | Vercel → Storage → create/connect a Blob store (injected automatically) |
| `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` | Yes before `AI_API_ENABLED=true` (warning if missing) | Upstash console (or Vercel Marketplace → Upstash) → Redis database → REST API → URL + token. Set both or neither. |
| `AI_API_ENABLED` | No (default `false`) | `true` only with Upstash set and the OpenRouter variables below |
| `OPENROUTER_API_KEY`, `OPENROUTER_DEFAULT_MODEL`, `OPENROUTER_ALLOWED_MODELS` | Only when `AI_API_ENABLED=true` | openrouter.ai/keys; the default model must be in the allowlist |
| `RATE_LIMIT_PERSISTENT` | No | Leave unset. `true` only to accept a per-instance in-memory AI limit without Upstash (startup warning) |
| `LGA_STORAGE_DRIVER` | No | Leave unset on Vercel (`fs` is refused there) |
| `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_APP_NAME`, `LOG_LEVEL`, `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_PREFIX`, `MAX_CHAT_*`, `OPENROUTER_TIMEOUT_MS` | No | Defaults are fine |

Must **not** be set in production: `OPENROUTER_MOCK` (startup error),
`LGA_SHARED_WORKSPACE` (ignored, warning), `LGA_SEED_DEV`, any
`NEXT_PUBLIC_*KEY/SECRET/TOKEN/PASSWORD` (startup error).

### Copying values from the local `.env` (checked 2026-12-07)

The local `.env` points at the same Neon database as production, but two of its
values are wrong for Vercel:

- `DIRECT_URL`: locally it is `localhost:5433` (the Docker DB). On Vercel use
  the Neon **direct** string, i.e. the value of `DATABASE_URL_UNPOOLED`.
- `LGA_STORAGE_DRIVER=fs`: do **not** copy it. Production refuses to boot with
  it on Vercel. Connect a Blob store instead (it sets `BLOB_READ_WRITE_TOKEN`).

Use the **same** `LGA_ENCRYPTION_KEY` as the local `.env`: local dev and
production share one database, so a key saved from either place must decrypt in
the other. (Production currently holds 0 encrypted secrets, so nothing breaks
either way today.) `LGA_SESSION_SECRET` may differ.

A dry run of the startup validation with exactly `DATABASE_URL`, `DIRECT_URL`
(= unpooled), `LGA_SESSION_SECRET` and `LGA_ENCRYPTION_KEY` from `.env` under
`VERCEL=1 NODE_ENV=production` passes, with two expected warnings (no Blob
store yet; no Upstash). Copying the whole `.env` fails on `LGA_STORAGE_DRIVER`.

### Deploy settings already in the repo

- `vercel.json` → `"regions": ["fra1"]`: functions run in Frankfurt, next to
  the Neon database (`aws-eu-central-1`). The default (US East) would add a
  transatlantic round trip to every query.
- `package.json` → `"engines": { "node": "24.x" }`: Vercel ignores `.nvmrc`; this
  keeps production on the Node version CI tests with.
- The GitHub repo is **public**. Its full history was scanned: no Neon
  password, session secret or encryption key was ever committed (only the
  local Docker password in `.env.example` / `docker-compose.yml`, which is
  intended).
- Vercel is not connected to the GitHub repo yet (no deployments on GitHub).
  Import `Mosijabb/LGA` in the Vercel dashboard; set the env vars **before** the
  first deploy.

## 2. External setup steps — BLOCKED (owner only)

1. **BLOCKED — Vercel env vars.** Add/verify every "Yes" variable above for
   Production and Preview. Check that `LGA_SESSION_SECRET` and
   `LGA_ENCRYPTION_KEY` are different and at least 32 characters (the new
   startup validation refuses to boot otherwise; the old code accepted shorter
   encryption keys).
2. **BLOCKED — Upstash (only if AI features are switched on).** Create an
   Upstash Redis database (region close to the Vercel functions), copy the REST
   URL and token into `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`,
   then set `AI_API_ENABLED=true`. Without Upstash the AI endpoints stay off in
   production (safe default).
3. **DONE 2026-12-07 — Neon migration 0008** (see section 3).
4. **BLOCKED — Deploy.** Merge/push and let Vercel deploy (env changes need a
   new deployment).
5. **BLOCKED — First account (required).** Checked 2026-12-07: no user in the
   production database has a password, so nobody can sign in until one is set.
   Run in your own terminal (it prompts for the password without echo and asks
   you to confirm the database host):
   `DATABASE_URL="<neon direct url>" DIRECT_URL="<neon direct url>" npm run user:create -- --email you@example.com --name "Your Name" --shared`.
   `--shared` joins the "Shared Workspace" that local open-access mode uses, so
   the data collected locally is visible after signing in; leave it out to start
   in a fresh workspace.
6. **Owner decision — leftover test data.** The production database holds 315
   users and 532 workspaces, none with a password. That looks like earlier
   integration-test runs that reached Neon before tests were pinned to a
   throwaway URL. Nothing was deleted. If you want it gone, take a Neon
   snapshot or branch first.

## 3. Migration steps

The Vercel build runs `prisma generate && next build` only. **It does not
apply migrations** (deliberate: a build-time migration would also run for
every preview deployment against whatever database it points at, and cannot
be rolled back together with the deployment). CI applies all migrations to a
fresh PostgreSQL 16 on every push (`database` and `e2e` jobs).

**Applied 2026-12-07:** `prisma/migrations/0008_application_document_workspace_index`
(one additive `CREATE INDEX "ApplicationDocument_workspaceId_createdAt_idx"`,
measured 25 ms → 1 ms on 48k rows). It was tested first on a throwaway Neon
branch copied from `production`, which was deleted afterwards, then applied to
`production`. Afterwards `migrate status` reported "Database schema is up to
date" and `migrate diff` against `schema.prisma` reported no difference. All
eight migrations are now applied on production.

Procedure for future migrations:

```bash
# 1. Safest: try it on a Neon branch first (Neon console → Branches → Create
#    branch from main), using that branch's DIRECT connection string.
export DATABASE_URL="<neon branch DIRECT url>"
export DIRECT_URL="$DATABASE_URL"
npx prisma migrate status      # expect: only the new migration not yet applied
npm run db:deploy              # = prisma migrate deploy
npx prisma migrate status      # expect: "Database schema is up to date"

# 2. Then the same three commands against the main branch DIRECT url.
#    Export the variables explicitly: Prisma also reads .env, and an exported
#    variable wins, so you always know which database you are migrating.
```

`CREATE INDEX` (not `CONCURRENTLY`) briefly blocks writes to
`ApplicationDocument`; for a single-user app with a small table this is
instant. If `migrate status` reports 0001–0007 as **not** applied on a
database that already has the tables (created earlier with `db push`), stop:
baseline first with `npx prisma migrate resolve --applied <name>` for each
existing migration, then deploy 0008.

## 4. Pre-deploy verification (all green locally on 2026-12-07)

Results of the last run (ship pass, re-run after the deploy-prep changes):
tsc clean, eslint clean, `npm audit` 0 vulnerabilities, vitest 613 passed / 50
skipped (DB suites skip without a database), build OK with no Cache-Control warning,
GitHub Actions CI green on `004aa85` (all three jobs), integration 49 passed /
1 skipped (live-API opt-in) on PostgreSQL 16, Playwright 40 passed / 24
skipped (project-specific skips) including the axe pass, against
`next start` on a migrated throwaway database with a seeded user.

Always export a throwaway database URL so nothing reaches Neon:

```bash
export DATABASE_URL="postgresql://skip@127.0.0.1:1/none" DIRECT_URL="$DATABASE_URL"
npx tsc --noEmit
npx eslint .
npx vitest run                # integration suites skip without a database
npm run build

# Integration + E2E (+ axe) against a throwaway PostgreSQL:
docker run -d --name lga-verify -e POSTGRES_USER=lga -e POSTGRES_PASSWORD=lga \
  -e POSTGRES_DB=lga -p 127.0.0.1:55439:5432 postgres:16-alpine
export DATABASE_URL="postgresql://lga:lga@127.0.0.1:55439/lga" DIRECT_URL="$DATABASE_URL"
npx prisma migrate deploy
npx vitest run tests/integration
LGA_NEW_PASSWORD=e2e-password-123 npm run user:create -- --email e2e@lagomium.local --yes
export LGA_SESSION_SECRET=$(openssl rand -hex 32) LGA_ENCRYPTION_KEY=$(openssl rand -base64 32)
npm run build && PORT=3101 npm run start &
E2E_BASE_URL=http://127.0.0.1:3101 E2E_EMAIL=e2e@lagomium.local E2E_PASSWORD=e2e-password-123 npx playwright test
# stop the server, then: docker rm -f lga-verify
```

After deploying: open the site → `/login` → sign in → Home loads. Check the
Vercel function logs for `Environment warnings` at cold start.

## 5. Rollback notes

- **Code:** Vercel → Deployments → previous deployment → "Promote to
  Production" (instant). This release has no data migration that the previous
  code depends on.
- **Migration 0008:** additive and backward compatible; the previous code runs
  fine with the index present, so it does not need to be rolled back. To drop
  it anyway: `DROP INDEX "ApplicationDocument_workspaceId_createdAt_idx";` and
  `DELETE FROM "_prisma_migrations" WHERE migration_name = '0008_application_document_workspace_index';`.
- **Startup validation refuses to boot:** the function log lists the variable
  names; fix them in Vercel and redeploy (or promote the previous deployment).
- **Upstash outage:** AI routes answer 503 (fail closed); the rest of the app is
  unaffected. Removing both `UPSTASH_*` variables turns the AI endpoints off in
  production (they need a persistent limiter).
- **Session/membership change:** sessions whose user is no longer a member of
  the workspace are rejected and deleted; affected users simply sign in again.

## 6. Accepted, non-blocking items (with evidence)

- ~550 arbitrary Tailwind size values: no exact-equivalent tokens exist (14px
  root makes the rem spacing scale non-px-exact; role text utilities set
  line-height). Documented in `DESIGN.md` → Known deviations.
- `package.json#prisma` is deprecated in favour of `prisma.config.ts` (build
  warning only). With a config file the Prisma CLI stops loading `.env`
  itself, so the move is left for the Prisma 7 upgrade.
- Hybrid vs on-site cannot be derived from stored listings (`isRemote` only);
  the UI now offers Remote / Not remote / Not specified. `docs/DECISIONS.md`.
