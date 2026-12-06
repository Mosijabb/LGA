# LGA (Lagomium Job Agent)

Next.js 16, Prisma, Neon Postgres, Tailwind v4, shadcn/ui. Single-user job search app.

## Rules
- Do only what the task asks. No unrelated refactors.
- Styling tasks: no logic, data, API, or routing changes.
- Database: NEVER run `prisma migrate dev`, `migrate reset`, or `db push`. Schema changes are additive only; show the SQL and ask before `migrate deploy`. DATABASE_URL may be a live database.
- Never kill or start dev servers. The user runs `npm run dev`.
- After every task run `npx tsc --noEmit` and `npm run build`. Show real output, never a summary only.
- Commit after each finished task with a clear message. Do not push.
- Show `git diff --stat` at the end of each task.
- Do not touch PFAS or barrier-coating content. Current focus: BioGlue (bio-based adhesives, wood bonding).

## Design
- Visual target: design/reference.html (tokens, spacing, components). Do not copy its JS or mock data.
- Inter font, 14px base, indigo primary #4f46e5, cards 12px radius.
- Sidebar links must be next/link without preventDefault.

## Known open items
- Score sort in api/jobs only sorts the current page (MatchAnalysis is a list relation).
- salaryMin of 0 serializes to null in workspace settings.
- Remove demo pages /agent, /workflow, /playground (check imports first).
- Add ESLint rule: no @openrouter/sdk outside src/lib/openrouter/.
- Make live Greenhouse test opt-in via RUN_LIVE_TESTS.
- Update README status section.
