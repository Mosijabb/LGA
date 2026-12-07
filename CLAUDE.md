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

## Domain rules
- docs/DOMAIN_RULES.md lists every discovery/matching/document rule and its module. Change both together.
- LGA is the only job-search app; the older ones are read-only in ~/projects/job-search/_archive/. Do not develop them.

## Known open items
- Settings has two tabs: /settings/preferences (one form, incl. exclusions and salary, applied by discovery and matching) and /settings/sources. /settings, /matches and /job-sources redirect.
- `package.json#prisma` is deprecated (Prisma 7 wants prisma.config.ts); moving it changes how the Prisma CLI loads .env, so it waits for the Prisma 7 upgrade.
- Integration tests write to whatever DATABASE_URL resolves to (.env is loaded by Prisma); run tests with DATABASE_URL="postgresql://skip@127.0.0.1:1/none" unless a DB run is intended.
