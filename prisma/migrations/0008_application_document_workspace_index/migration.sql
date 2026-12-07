-- Generated offline with `prisma migrate diff`; verified on a throwaway
-- PostgreSQL 16. Not applied to Neon yet: the build does NOT run migrations,
-- apply with `npm run db:deploy` against the direct Neon URL before deploying
-- (exact steps in SHIP_CHECKLIST.md).
-- Additive: one index for "recent documents in a workspace" lists
-- (Home, Activity, Attention). Plain CREATE INDEX briefly blocks writes to
-- ApplicationDocument; the table is small, so this is expected to be instant.
-- CreateIndex
CREATE INDEX "ApplicationDocument_workspaceId_createdAt_idx" ON "ApplicationDocument"("workspaceId", "createdAt");

