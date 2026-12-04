-- Migration 0006: job provenance (JobSourceRef) + assessment versioning/history.
--
-- ADDITIVE ONLY. This migration creates new tables, adds nullable/defaulted
-- columns, adds indexes and backfills from existing data. It contains no DROP
-- and no destructive change, so it is safe to run on a live database.

-- ---------------------------------------------------------------------------
-- JobSourceRef — one row per (source, external posting) that maps to a job.
-- Lets a canonical listing link several sources instead of a single sourceId.
-- ---------------------------------------------------------------------------
CREATE TABLE "JobSourceRef" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "externalId" TEXT,
    "url" TEXT NOT NULL,
    "rawPayload" JSONB,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobSourceRef_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "JobSourceRef_sourceId_externalId_key" ON "JobSourceRef"("sourceId", "externalId");
CREATE INDEX "JobSourceRef_workspaceId_jobId_idx" ON "JobSourceRef"("workspaceId", "jobId");
CREATE INDEX "JobSourceRef_jobId_idx" ON "JobSourceRef"("jobId");

ALTER TABLE "JobSourceRef" ADD CONSTRAINT "JobSourceRef_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "JobSourceRef" ADD CONSTRAINT "JobSourceRef_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "JobListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "JobSourceRef" ADD CONSTRAINT "JobSourceRef_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "JobSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- MatchAssessment — append-only assessment history (never overwrites).
-- ---------------------------------------------------------------------------
CREATE TABLE "MatchAssessment" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "profileId" TEXT,
    "score" INTEGER NOT NULL,
    "band" "MatchBand" NOT NULL,
    "breakdownJson" JSONB NOT NULL,
    "evidenceJson" JSONB NOT NULL,
    "matchedJson" JSONB NOT NULL,
    "missingJson" JSONB NOT NULL,
    "concernsJson" JSONB NOT NULL,
    "reasonsJson" JSONB NOT NULL,
    "weightsJson" JSONB NOT NULL,
    "semanticDelta" INTEGER DEFAULT 0,
    "semanticJson" JSONB,
    "scoringConfigVersion" INTEGER NOT NULL DEFAULT 1,
    "jobContentHash" TEXT,
    "masterCvVersion" INTEGER,
    "computedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchAssessment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MatchAssessment_workspaceId_jobId_computedAt_idx" ON "MatchAssessment"("workspaceId", "jobId", "computedAt");

ALTER TABLE "MatchAssessment" ADD CONSTRAINT "MatchAssessment_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MatchAssessment" ADD CONSTRAINT "MatchAssessment_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "JobListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- MatchAnalysis — scoring config version + the inputs the score was computed
-- from (so an unchanged job/profile/scoring config can skip re-assessment).
-- The new columns are nullable or defaulted, so existing rows keep working.
-- ---------------------------------------------------------------------------
ALTER TABLE "MatchAnalysis" ADD COLUMN "scoringConfigVersion" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "MatchAnalysis" ADD COLUMN "jobContentHash" TEXT;
ALTER TABLE "MatchAnalysis" ADD COLUMN "masterCvVersion" INTEGER;

CREATE INDEX "MatchAnalysis_workspaceId_computedAt_idx" ON "MatchAnalysis"("workspaceId", "computedAt");

-- ---------------------------------------------------------------------------
-- Composite indexes for the common list queries.
-- ---------------------------------------------------------------------------
CREATE INDEX "JobListing_workspaceId_status_createdAt_idx" ON "JobListing"("workspaceId", "status", "createdAt");
CREATE INDEX "JobListing_workspaceId_lastSeenAt_idx" ON "JobListing"("workspaceId", "lastSeenAt");

-- ---------------------------------------------------------------------------
-- Backfill: one JobSourceRef per existing listing preserves its provenance.
-- (JobListing is already unique on (sourceId, externalId), so this cannot
-- conflict; NULL external ids are distinct in Postgres.)
-- ---------------------------------------------------------------------------
INSERT INTO "JobSourceRef" ("id", "workspaceId", "jobId", "sourceId", "externalId", "url", "rawPayload", "firstSeenAt", "lastSeenAt")
SELECT gen_random_uuid()::text, j."workspaceId", j."id", j."sourceId", j."externalId", j."sourceUrl", j."rawPayload", j."firstSeenAt", j."lastSeenAt"
FROM "JobListing" j;

-- Backfill: seed assessment history from the current match analyses.
INSERT INTO "MatchAssessment" (
    "id", "workspaceId", "jobId", "profileId", "score", "band",
    "breakdownJson", "evidenceJson", "matchedJson", "missingJson", "concernsJson",
    "reasonsJson", "weightsJson", "semanticDelta", "semanticJson",
    "scoringConfigVersion", "jobContentHash", "masterCvVersion", "computedAt"
)
SELECT
    gen_random_uuid()::text, m."workspaceId", m."jobId", m."profileId", m."score", m."band",
    m."breakdownJson", m."evidenceJson", m."matchedJson", m."missingJson", m."concernsJson",
    m."reasonsJson", m."weightsJson", m."semanticDelta", m."semanticJson",
    1, j."contentHash", NULL, m."computedAt"
FROM "MatchAnalysis" m
JOIN "JobListing" j ON j."id" = m."jobId";

-- Backfill: stamp the current inputs onto each stored analysis so the next run
-- can detect an unchanged job.
UPDATE "MatchAnalysis" m
SET "jobContentHash" = j."contentHash"
FROM "JobListing" j
WHERE m."jobId" = j."id";

UPDATE "MatchAnalysis" m
SET "masterCvVersion" = sub."v"
FROM (
    SELECT mc."workspaceId" AS "ws", MAX(r."version") AS "v"
    FROM "MasterCv" mc
    JOIN "MasterCvRevision" r ON r."masterCvId" = mc."id"
    WHERE mc."isCurrent" = true
    GROUP BY mc."workspaceId"
) sub
WHERE sub."ws" = m."workspaceId";
