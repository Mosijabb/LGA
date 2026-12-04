-- Add the extended application pipeline stages and a Discover performance index.
-- Adding enum values is non-destructive: existing rows keep their value.
ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'AWAITING_ASSESSMENT' AFTER 'DISCOVERED';
ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'SHORTLISTED' AFTER 'ASSESSED';
ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'PREPARING_APPLICATION' AFTER 'SHORTLISTED';
ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'AWAITING_APPROVAL' AFTER 'PREPARING_APPLICATION';

-- Discover lists jobs newest-first within a workspace; this index removes the sort.
CREATE INDEX IF NOT EXISTS "JobListing_workspaceId_firstSeenAt_idx" ON "JobListing"("workspaceId", "firstSeenAt");
