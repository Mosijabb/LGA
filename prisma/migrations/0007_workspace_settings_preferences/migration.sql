-- Add excludedCompanies, excludedKeywords, salaryMin, salaryMax, currency to WorkspaceSettings

ALTER TABLE "WorkspaceSettings" ADD COLUMN "excludedCompanies" TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE "WorkspaceSettings" ADD COLUMN "excludedKeywords" TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE "WorkspaceSettings" ADD COLUMN "salaryMin" NUMERIC(12, 2);
ALTER TABLE "WorkspaceSettings" ADD COLUMN "salaryMax" NUMERIC(12, 2);
ALTER TABLE "WorkspaceSettings" ADD COLUMN "currency" TEXT;