// ---------------------------------------------------------------------------
// CV import repository (Upload rows with ownerType = CV_IMPORT)
// ---------------------------------------------------------------------------
// Every query carries the workspaceId and the CV_IMPORT owner type, so one
// workspace can never read or mutate another's documents. Public reads never
// select `storageKey` or `extractedText`; the text has its own accessor and the
// storage key is only returned by `claimCvImportForProcessing` for server-side use.
//
// Status transitions are enforced in the WHERE clause of each write (a
// compare-and-set), which is what makes processing idempotent under retries and
// concurrent requests:
//   PENDING -> PROCESSING            (claim; also FAILED-retryable, stale PROCESSING)
//   PROCESSING -> EXTRACTED | OCR_REQUIRED | FAILED   (only from PROCESSING)
import "server-only";

import { Prisma, UploadStatus } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";
import { dbCall } from "@/lib/db/repositories/base";
import type { DbResult } from "@/lib/db/errors";
import {
  CV_IMPORT_OWNER_TYPE,
  MAX_PROCESSING_ATTEMPTS,
  RETRYABLE_ERROR_CODES,
  STALE_PROCESSING_MS,
  type ExtractionMeta,
} from "@/features/cv-management/import/constants";

/** Fields safe to return to clients: no storage key, no document text. */
export const CV_IMPORT_PUBLIC_SELECT = {
  id: true,
  workspaceId: true,
  filename: true,
  mimeType: true,
  sizeBytes: true,
  status: true,
  pageCount: true,
  parser: true,
  extractionMeta: true,
  extractedAt: true,
  errorCode: true,
  errorMessage: true,
  attemptCount: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UploadSelect;

export type CvImportRecord = Prisma.UploadGetPayload<{ select: typeof CV_IMPORT_PUBLIC_SELECT }>;

/** Server-internal view that includes the opaque storage key. */
export type CvImportInternal = CvImportRecord & { storageKey: string };

const INTERNAL_SELECT = { ...CV_IMPORT_PUBLIC_SELECT, storageKey: true } satisfies Prisma.UploadSelect;

const scoped = (workspaceId: string, id?: string) => ({
  workspaceId,
  ownerType: CV_IMPORT_OWNER_TYPE,
  ...(id ? { id } : {}),
});

export interface CreateCvImportInput {
  workspaceId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  storageKey: string;
}

export const cvImportDedupeKey = (sha256: string) => `cv-import:${sha256}`;

export async function findCvImportByHash(
  workspaceId: string,
  sha256: string
): Promise<DbResult<CvImportRecord | null>> {
  return dbCall(
    () =>
      prisma.upload.findFirst({
        where: { ...scoped(workspaceId), dedupeKey: cvImportDedupeKey(sha256) },
        select: CV_IMPORT_PUBLIC_SELECT,
      }),
    { operation: "findCvImportByHash", workspaceId }
  );
}

/**
 * Create the Upload row for an already-stored original. If an identical file
 * (same SHA-256) was imported into this workspace concurrently, the unique
 * (workspaceId, dedupeKey) index rejects the insert and the existing row is
 * returned with `created: false` so the caller can discard its duplicate blob.
 */
export async function createCvImport(
  input: CreateCvImportInput
): Promise<DbResult<{ record: CvImportRecord; created: boolean }>> {
  return dbCall(
    async () => {
      try {
        const record = await prisma.upload.create({
          data: {
            workspaceId: input.workspaceId,
            ownerType: CV_IMPORT_OWNER_TYPE,
            filename: input.filename,
            mimeType: input.mimeType,
            sizeBytes: input.sizeBytes,
            sha256: input.sha256,
            storageKey: input.storageKey,
            dedupeKey: cvImportDedupeKey(input.sha256),
            status: UploadStatus.PENDING,
          },
          select: CV_IMPORT_PUBLIC_SELECT,
        });
        return { record, created: true };
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          const existing = await prisma.upload.findFirst({
            where: { ...scoped(input.workspaceId), dedupeKey: cvImportDedupeKey(input.sha256) },
            select: CV_IMPORT_PUBLIC_SELECT,
          });
          if (existing) return { record: existing, created: false };
        }
        throw error;
      }
    },
    { operation: "createCvImport", workspaceId: input.workspaceId }
  );
}

export async function getCvImport(
  workspaceId: string,
  id: string
): Promise<DbResult<CvImportRecord | null>> {
  return dbCall(
    () => prisma.upload.findFirst({ where: scoped(workspaceId, id), select: CV_IMPORT_PUBLIC_SELECT }),
    { operation: "getCvImport", workspaceId }
  );
}

export async function listCvImports(workspaceId: string, take = 50): Promise<DbResult<CvImportRecord[]>> {
  return dbCall(
    () =>
      prisma.upload.findMany({
        where: scoped(workspaceId),
        select: CV_IMPORT_PUBLIC_SELECT,
        orderBy: { createdAt: "desc" },
        take,
      }),
    { operation: "listCvImports", workspaceId }
  );
}

/** Extracted text lives behind its own accessor so status reads stay small. */
export async function getCvImportText(
  workspaceId: string,
  id: string
): Promise<DbResult<{ status: UploadStatus; text: string | null } | null>> {
  return dbCall(
    async () => {
      const row = await prisma.upload.findFirst({
        where: scoped(workspaceId, id),
        select: { status: true, extractedText: true },
      });
      return row ? { status: row.status, text: row.extractedText } : null;
    },
    { operation: "getCvImportText", workspaceId }
  );
}

/**
 * Atomically claim an import for processing. Returns the internal record when
 * THIS caller won the claim, or `null` when the import is not claimable (already
 * processing elsewhere, already finished, non-retryable failure, attempts
 * exhausted, or not in this workspace).
 */
export async function claimCvImportForProcessing(
  workspaceId: string,
  id: string,
  now: Date = new Date()
): Promise<DbResult<CvImportInternal | null>> {
  return dbCall(
    async () => {
      const staleCutoff = new Date(now.getTime() - STALE_PROCESSING_MS);
      const claimed = await prisma.upload.updateMany({
        where: {
          ...scoped(workspaceId, id),
          attemptCount: { lt: MAX_PROCESSING_ATTEMPTS },
          OR: [
            { status: UploadStatus.PENDING },
            { status: UploadStatus.FAILED, errorCode: { in: [...RETRYABLE_ERROR_CODES] } },
            { status: UploadStatus.PROCESSING, processingStartedAt: { lt: staleCutoff } },
          ],
        },
        data: {
          status: UploadStatus.PROCESSING,
          processingStartedAt: now,
          attemptCount: { increment: 1 },
        },
      });
      if (claimed.count !== 1) return null;
      return prisma.upload.findFirst({ where: scoped(workspaceId, id), select: INTERNAL_SELECT });
    },
    { operation: "claimCvImportForProcessing", workspaceId }
  );
}

export interface CompleteExtractionInput {
  workspaceId: string;
  id: string;
  text: string;
  pageCount: number | null;
  parser: string;
  meta: ExtractionMeta;
  now?: Date;
}

/** PROCESSING -> EXTRACTED. Returns false if the claim was lost. */
export async function completeCvImportExtraction(
  input: CompleteExtractionInput
): Promise<DbResult<boolean>> {
  return dbCall(
    async () => {
      const result = await prisma.upload.updateMany({
        where: { ...scoped(input.workspaceId, input.id), status: UploadStatus.PROCESSING },
        data: {
          status: UploadStatus.EXTRACTED,
          extractedText: input.text,
          extractedAt: input.now ?? new Date(),
          pageCount: input.pageCount,
          parser: input.parser,
          extractionMeta: input.meta as unknown as Prisma.InputJsonValue,
          errorCode: null,
          errorMessage: null,
        },
      });
      return result.count === 1;
    },
    { operation: "completeCvImportExtraction", workspaceId: input.workspaceId }
  );
}

export interface FinishWithoutTextInput {
  workspaceId: string;
  id: string;
  status: "OCR_REQUIRED" | "FAILED";
  errorCode: string;
  errorMessage: string;
  parser: string | null;
  pageCount: number | null;
  meta?: ExtractionMeta;
}

/**
 * PROCESSING -> OCR_REQUIRED | FAILED. Never touches the stored original or any
 * other upload, and leaves no partial text behind.
 */
export async function finishCvImportWithoutText(
  input: FinishWithoutTextInput
): Promise<DbResult<boolean>> {
  return dbCall(
    async () => {
      const result = await prisma.upload.updateMany({
        where: { ...scoped(input.workspaceId, input.id), status: UploadStatus.PROCESSING },
        data: {
          status: input.status === "OCR_REQUIRED" ? UploadStatus.OCR_REQUIRED : UploadStatus.FAILED,
          extractedText: null,
          extractedAt: null,
          pageCount: input.pageCount,
          parser: input.parser,
          extractionMeta: input.meta ? (input.meta as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
          errorCode: input.errorCode,
          errorMessage: input.errorMessage,
        },
      });
      return result.count === 1;
    },
    { operation: "finishCvImportWithoutText", workspaceId: input.workspaceId }
  );
}

