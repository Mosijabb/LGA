# 01 — Product

Product: LGA (Lagomium Job Agent). Single user first, SaaS later.

- Code does deterministic work (fetch, normalize, dedupe, filter, score, track, report). AI does semantic work only (understand jobs, explain fit, tailor CV, write cover letters).
- Never invent candidate facts. Every generated document must be grounded in the Master CV.
- Never drop tables or delete user data. Migrations are additive.
- No fake data, no fake progress, no buttons that do nothing, no success shown for failed or unverified operations.
- Every user-owned table has a workspaceId column, scoped through the existing repositories (multi-tenant ready).
- Every API route: validate input (zod), authorize, return a consistent error shape, log.
- Long-running work (discovery, AI generation) runs as chunked, resumable background jobs with persisted status. The UI shows live per-step status.
- Performance budget: list pages load in under 1 s with 5,000 jobs (pagination, indexes, no N+1). No LLM call in a page render path.
- Read only the files needed for the task. Do not scan the whole repo each time.
- At the end of each task write a summary (changes, files, what is still broken, under 40 lines) to docs/progress/<task-name>.md.
- Never run prisma migrate deploy or any migration against the production Neon database directly. Create a Neon branch (backup) first, test the migration on it, then apply. Tests and benchmarks must use a branch or local database, never production data.
- Append-only history tables are never updated in place.
