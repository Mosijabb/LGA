-- Milestone 2.2: CV import & document text extraction.
--
-- Extends the existing "Upload" model (no new table) with the import lifecycle
-- statuses and the extraction result columns. All new columns are nullable or
-- defaulted, so existing rows (legacy CV uploads) remain valid and unchanged.

-- AlterEnum
ALTER TYPE "UploadStatus" ADD VALUE 'EXTRACTED';
ALTER TYPE "UploadStatus" ADD VALUE 'OCR_REQUIRED';

-- AlterTable
ALTER TABLE "Upload"
    ADD COLUMN "dedupeKey" TEXT,
    ADD COLUMN "extractedText" TEXT,
    ADD COLUMN "extractedAt" TIMESTAMP(3),
    ADD COLUMN "pageCount" INTEGER,
    ADD COLUMN "parser" TEXT,
    ADD COLUMN "extractionMeta" JSONB,
    ADD COLUMN "errorCode" TEXT,
    ADD COLUMN "errorMessage" TEXT,
    ADD COLUMN "attemptCount" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "processingStartedAt" TIMESTAMP(3);

-- CreateIndex
-- NULL dedupeKey values (legacy rows) are distinct, so this cannot conflict with
-- existing data.
CREATE UNIQUE INDEX "Upload_workspaceId_dedupeKey_key" ON "Upload"("workspaceId", "dedupeKey");
