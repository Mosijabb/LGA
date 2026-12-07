# LGA: to-dos and good-to-know

_Last updated: 2026-12-07. Exact commands are in [SHIP_CHECKLIST.md](SHIP_CHECKLIST.md); the reasons behind decisions are in [docs/DECISIONS.md](docs/DECISIONS.md)._

## To-do (in order)

- [x] **Review and merge** branch `remediation/2026-12-07` into `main`, then push (done 2026-12-07; `main` is on GitHub).
- [ ] **Import the repo in Vercel.** Vercel is not connected to `Mosijabb/LGA` yet. Region (`fra1`) and Node (24.x) are already set in the repo.
- [ ] **Vercel env vars, for Production and Preview** (which local values to copy and which not: SHIP_CHECKLIST.md §1):
  - `DATABASE_URL`, and `DIRECT_URL` = the Neon unpooled string (not the local `localhost:5433` one)
  - `LGA_SESSION_SECRET` (`openssl rand -hex 32`, at least 32 characters)
  - `LGA_ENCRYPTION_KEY` (`openssl rand -base64 32`, at least 32 characters, and different from the session secret)

  Production now **refuses to boot** if these are missing or invalid. Do not copy `LGA_STORAGE_DRIVER=fs`. Use the same `LGA_ENCRYPTION_KEY` as `.env` (dev and production share the database).
- [ ] **Blob store:** connect a Vercel Blob store (sets `BLOB_READ_WRITE_TOKEN`), or CV import is unavailable.
- [ ] **Create your sign-in account** with `npm run user:create … --shared` (command in SHIP_CHECKLIST.md §2.5). No production user has a password yet, so sign-in is impossible until you do.
- [ ] Decide on the **leftover test data** in Neon (315 users, 532 workspaces, none with a password; SHIP_CHECKLIST.md §2.6). Nothing was deleted.
- [x] **Migration 0008** (`application_document_workspace_index`, one additive `CREATE INDEX`): done 2026-12-07. Tested on a throwaway Neon branch copied from production, then applied to production; `migrate status` is up to date and `migrate diff` shows no drift. The build does *not* run migrations, so future ones still need `npm run db:deploy`.
- [ ] **Before `AI_API_ENABLED=true`:** create an Upstash Redis database and set `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`. Without them, production AI routes return 503 (fails closed).
- [ ] Set a **credit limit** on the OpenRouter key.
- [ ] Deploy, then run the post-deploy checks in SHIP_CHECKLIST.md.
- [ ] Optional: `docker rmi postgres:16-alpine` (the throwaway test DB image).

## Product gaps

- [x] Job Preferences **exclusions and salary** are applied (2026-12-07): discovery skips excluded companies and title words, automatic preparation never prepares an excluded job, and the salary range feeds the fit score.
- [x] `/matches` redirects to Jobs and `/job-sources` to Settings → Job sources (2026-12-07).

## Known, accepted, not blocking

- About 550 hard-coded size values remain (mostly font sizes). Only no-visual-change token swaps were made; the list is in DESIGN.md.
- Fixed 2026-12-07: the Pipeline inset-bar bug, and the hard-coded "MJ" initials (the shell now shows the signed-in user).
- `package.json#prisma` deprecation warning: left for the Prisma 7 upgrade (a `prisma.config.ts` stops the CLI loading `.env` itself).
- Integration and e2e tests need a Postgres and are skipped in the default `vitest run`. Run them against a local Docker DB (see README).
- `package.json#overrides` pins patched transitive deps (`zod` under `@vercel/blob`; `effect` and `deepmerge-ts` under `@prisma/config`). Drop them when Prisma or `@vercel/blob` ship the fixes themselves. Check with `npm audit`.
- Local dev and production use the **same Neon database**. Consider a separate Neon branch for local dev.

## Good to know

- **Never point tests or scripts at Neon by accident.** `.env` holds the Neon URLs, and Prisma lets an exported env var win, so always export a dummy or scratch `DATABASE_URL` and `DIRECT_URL` for tests.
- **Layout:** signed-in pages live in the route group `src/app/(app)/` (the shell persists across navigation). `/login` is outside it. URLs did not change. The rename map is in `~/projects/LGA-route-group-moves.txt`.
- **Source of truth for design:** `src/app/globals.css` (identical to `design/reference.html`). DESIGN, COMPONENTS and `.clinerules` were rewritten to match it.
- **Dark-mode primary colour** changed from `#7c74f0` to `#918bf3` for WCAG contrast.
- **Security:**
  - Server-side fetches of user-supplied RSS URLs go through `src/lib/net/safe-fetch.ts`, which blocks private and internal addresses, pins the connection to the checked IP, and re-checks every redirect.
  - Sessions need a current workspace membership.
  - Agent recovery skips executions younger than 5 minutes.
  - There is one `fail()` helper, and it always hides internal messages.
  - All query and path params are validated with zod.
- **Workplace filter** is now Remote / Not remote / Not specified, because jobs only store a remote flag.
- **Rate limiter:** Upstash when configured; in-memory otherwise, with a production warning.
- **E2E** includes axe accessibility checks (light and dark).
- `CLAUDE.md` says "commit after each task". That was intentionally not followed during the review-first remediation.

## Consolidation (done 2026-12-07)

LGA is the only job-search app. The other apps' useful features were ported (see
[docs/DOMAIN_RULES.md](docs/DOMAIN_RULES.md) → Provenance) and the apps were moved,
unchanged, to `~/projects/job-search/_archive/`. Not imported: Job Radar's
`job_radar.db` (615 discovered listings, all status "New", no application history)
and job-search-agent's two tracked applications (Mat4green, Råda Coating). Add those
two by hand if they are still relevant; re-running discovery finds current listings.

- [ ] After deploying, add a Teamtailor or SmartRecruiters source for a target
      employer and a Science/Nature Careers source with your keywords, run Discover,
      and check that a job seen on two sources shows once.
- [ ] Re-assess saved jobs (Jobs → Assess) so stored scores include the new
      hard-requirement gates and the interview-chance estimate.
