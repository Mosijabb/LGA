# Audit report: LGA (Lagomium Job Agent)

_Post-move check, 2026-12-07. Branch `audit/2026-12-07`, created from `remediation/2026-12-07` (81f3e6c)._

## What it is

The main job-search product. Single-user app: job discovery from 16 sources, CV import and Master CV,
deterministic fit scoring, tailored CV and cover-letter prep, application pipeline with history and
CSV report, and an OpenRouter agent runtime with usage and cost logging.

- **Stack:** Next.js 16 App Router, TypeScript, Tailwind v4, Prisma, Postgres (Neon in prod, Docker locally), Vercel.
- **Location:** moved on 2026-12-07 from `~/projects/LGA` to `~/projects/job-search/LGA`.
- **Run:** `npm run dev` (the owner runs dev servers). Create users with `npm run user:create`.
- **Tests:** export a dead `DATABASE_URL` / `DIRECT_URL` first (Prisma's `.env` points at Neon), then `npx vitest run tests/unit tests/components`.

## Findings

| Severity | Area | Finding | Status |
|---|---|---|---|
| High | Release | Remediation and audit work is merged into `main` and pushed (2026-12-07). Not deployed yet. | Open (owner: deploy) |
| High | Config | Production refuses to boot without `DATABASE_URL`, `DIRECT_URL`, `LGA_SESSION_SECRET`, `LGA_ENCRYPTION_KEY` in Vercel | Open (owner) |
| High | DB | Migration 0008 (one additive index) is not applied to Neon yet. Apply it on a Neon branch first. | Open (owner) |
| Medium | AI | `AI_API_ENABLED=true` needs Upstash Redis. Without it, AI routes return 503 (fails closed). The OpenRouter key has no credit limit yet. | Open (owner) |
| Medium | Product | Job Preferences exclusions and salary were saved but not applied by discovery or matching | Fixed (ship pass) |
| High | Product | Editing the Master CV always failed (404), and the Master CV card never showed an imported profile | Fixed (ship pass) |
| Medium | Product | Home "documents to review" queried a document kind that is never stored, so it was always empty | Fixed (ship pass) |
| Low | Product | `/matches` and `/job-sources` were not in the nav | Fixed: they redirect to Jobs and Settings → Job sources |
| Low | Design | Pipeline inset-bar bug. Hard-coded "MJ" initials. | Fixed (ship pass) |
| Low | Design | About 550 hard-coded size values remain | Accepted |
| Low | Tooling | `package.json#prisma` is deprecated (Prisma 7 wants `prisma.config.ts`). Build warning only. | Open (new, minor) |
| Info | Move | No hard-coded old absolute paths in the repo. Docs point to `~/projects/LGA-route-group-moves.txt` and `~/projects/PORTFOLIO_OVERLAP.md`; both still exist. | OK |

## Ship pass (2026-12-07, after this audit)

Fixes and a UI/UX pass on `main`, one commit per task (see `git log`):

- Exclusions and salary from Job preferences are applied: discovery skips excluded companies and title words (counted per source), automatic preparation never prepares an excluded job, the salary range feeds the fit score, and excluded or underpaid jobs get a concern.
- CV & Profile: the Master CV card shows the structured profile; editing the objective saves through `PATCH /api/cv/master`.
- Shell: the signed-in user's initials, name, email and workspace in the account menu.
- Home: readable attention and activity items, follow-up due labels, best matches limited to the fit threshold.
- Settings: two tabs (Job preferences, Job sources); one validated preferences form with an unsaved-changes bar; `/settings`, `/matches` and `/job-sources` redirect.
- Sign-in page redesign; Jobs shows one stage badge; Pipeline accent bar; Activity fits a laptop screen; consistent dates.

Verified on a throwaway Docker Postgres (never Neon): tsc, eslint, vitest (613 passed / 50 skipped), integration (49 passed / 1 skipped), `npm run build`, and Playwright with axe (40 passed / 24 skipped) against `next start`.

## Changes made in the audit pass

- Created branch `audit/2026-12-07`. Added this report.
- Nothing was broken by the move, so no code changes were needed.

## Verification (2026-12-07, after the move)

All commands were run with `DATABASE_URL=DIRECT_URL=postgresql://…@127.0.0.1:1/…` (dead URL, never Neon).

| Command | Result |
|---|---|
| `npx vitest run tests/unit` | 59 files, **556 passed** |
| `npx vitest run tests/components` | 6 files, **34 passed** |
| `npx tsc --noEmit` | pass (0 errors) |
| `npx eslint .` | pass (0 problems) |
| `npx prisma validate` | schema valid |
| `npm run build` (dead DB URL) | pass. Compiled successfully; one Prisma deprecation warning. |
| Integration (49) and e2e (40) | skipped. They need Docker Postgres or a browser (see SHIP_CHECKLIST section 4). |

## Next-step plan

LGA stays the **single job-search product**. The other three apps (`job agent vercel`, `Lagomium Job Agent`,
`job searcher python`) get their unique features ported into LGA and are then archived. Suggested order:

1. Ship LGA as-is: merge, env vars, migration 0008, deploy, smoke test.
2. Port from Lagomium FastAPI: DOCX templates plus the ATS validator, LLM scoring against CV evidence,
   and the Workable, SmartRecruiters, JSearch, Reed and Findwork connectors.
3. Port from Job Radar: the Teamtailor connector, Swedish city aliasing in dedup, the interview-probability
   score, and multi-track search profiles. Optionally import its SQLite jobs.
4. Port from job agent vercel: CV versioning (one active version), and invite-only multi-user only if you need it.
5. Close the product gaps: apply exclusions and salary in discovery and matching, and decide on the nav for `/matches` and `/job-sources`.

## To-do

- [x] Review and merge `remediation/2026-12-07` and `audit/2026-12-07` into `main`, then push
- [ ] Set the Vercel env vars for Production and Preview (`DATABASE_URL`, `DIRECT_URL`, `LGA_SESSION_SECRET`, `LGA_ENCRYPTION_KEY`)
- [ ] Apply migration 0008 with `npm run db:deploy`: Neon branch first, then main
- [ ] Deploy and run the post-deploy checks in SHIP_CHECKLIST.md
- [ ] Before `AI_API_ENABLED=true`: set up Upstash Redis and set an OpenRouter credit limit
- [x] Apply Job Preferences exclusions and salary in discovery and matching
- [x] Decide on `/matches` and `/job-sources` (they redirect)
- [ ] Port features from the three sibling apps (see the plan above), then archive them
- [ ] Later: move Prisma config from `package.json` to `prisma.config.ts` (before Prisma 7)
- [ ] Optional: `docker rmi postgres:16-alpine`

## More detail

- [TODO_AND_NOTES.md](TODO_AND_NOTES.md): owner to-dos and good-to-know
- [SHIP_CHECKLIST.md](SHIP_CHECKLIST.md): env vars, migrations, verification and rollback commands
- [docs/DECISIONS.md](docs/DECISIONS.md), [CLAUDE.md](CLAUDE.md), `~/projects/PORTFOLIO_OVERLAP.md`
