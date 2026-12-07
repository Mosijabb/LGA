// ---------------------------------------------------------------------------
// CV import pipeline
// ---------------------------------------------------------------------------
// Orchestrates: validate -> store original -> create Upload row -> claim ->
// extract -> validate result -> persist -> status. It runs inside the request
// (no background task survives a Vercel invocation) and is idempotent:
//   - identical bytes re-uploaded into a workspace map to the existing import
//     (unique workspaceId+dedupeKey) instead of creating a duplicate;
//   - processing is claimed with a compare-and-set, so concurrent or repeated
//     calls never extract the same document twice;
//   - finished imports (EXTRACTED / OCR_REQUIRED / non-retryable FAILED) are
//     returned as-is.
// Extracted text is stored on the Upload row only; the Master CV is never read
// or written here. Logs carry ids, codes and counts - never document content.
import "server-only";

import { randomUUID } from "node:crypto";

import { appErrors } from "@/lib/errors/app-error";
import { getAppEnv } from "@/lib/env/app";
import { logger } from "@/lib/logger";
import {
  claimCvImportForProcessing,
  completeCvImportExtraction,
  createCvImport,
  finishCvImportWithoutText,
  findCvImportByHash,
  getCvImport,
  type CvImportInternal,
  type CvImportRecord,
} from "@/lib/db/repositories/cv-import";
import { getDocumentStorage, type DocumentStorage } from "@/lib/storage/document-storage";

import {
  EXTENSION_BY_KIND,
  IMPORT_ERROR_MESSAGES,
  MIME_BY_KIND,
  OCR_REQUIRED_MESSAGE,
  isRetryableErrorCode,
  type CvDocumentKind,
  type ExtractionOutcome,
  type ImportErrorCode,
} from "./constants";
import { extractDocxText } from "./docx-extractor";
import { extractPdfText } from "./pdf-extractor";
import { validateCvFile } from "./validate-file";

export interface PipelineDeps {
  /** Defaults to the configured storage driver. Injectable for tests. */
  storage?: DocumentStorage;
  /** Defaults to LGA_CV_MAX_UPLOAD_BYTES. */
  maxBytes?: number;
}

export interface ImportCvInput {
  workspaceId: string;
  filename: string;
  declaredMimeType?: string | null;
  bytes: Buffer;
}

export interface ImportCvResult {
  record: CvImportRecord;
  /** True when identical content already existed and no new import was created. */
  deduplicated: boolean;
}

function kindFromMime(mimeType: string): CvDocumentKind | null {
  if (mimeType === MIME_BY_KIND.pdf) return "pdf";
  if (mimeType === MIME_BY_KIND.docx) return "docx";
  return null;
}

/** Server-generated key. User-supplied names never reach the storage path. */
export function buildStorageKey(workspaceId: string, kind: CvDocumentKind): string {
  return `cv-imports/${workspaceId}/${randomUUID()}${EXTENSION_BY_KIND[kind]}`;
}

function unwrap<T>(result: { ok: true; data: T } | { ok: false; error: Error }): T {
  if (!result.ok) throw result.error;
  return result.data;
}

function runExtractor(kind: CvDocumentKind, bytes: Buffer): Promise<ExtractionOutcome> {
  return kind === "pdf" ? extractPdfText(bytes) : extractDocxText(bytes);
}

async function recordFailure(
  claimed: CvImportInternal,
  code: ImportErrorCode,
  parser: string | null = null
): Promise<void> {
  unwrap(
    await finishCvImportWithoutText({
      workspaceId: claimed.workspaceId,
      id: claimed.id,
      status: "FAILED",
      errorCode: code,
      errorMessage: IMPORT_ERROR_MESSAGES[code],
      parser,
      pageCount: null,
    })
  );
  logger.warn("cv_import.failed", { importId: claimed.id, code });
}

/** Process a claimed import. Always leaves the row in a terminal state. */
async function processClaimed(claimed: CvImportInternal, storage: DocumentStorage): Promise<void> {
  const { workspaceId, id } = claimed;
  try {
    const kind = kindFromMime(claimed.mimeType);
    if (!kind) return await recordFailure(claimed, "EXTRACTION_FAILED");

    let bytes: Buffer | null;
    try {
      bytes = await storage.get(claimed.storageKey);
    } catch {
      return await recordFailure(claimed, "STORAGE_READ_FAILED");
    }
    if (!bytes) return await recordFailure(claimed, "STORAGE_MISSING");

    const outcome = await runExtractor(kind, bytes);

    if (outcome.kind === "text") {
      unwrap(
        await completeCvImportExtraction({
          workspaceId,
          id,
          text: outcome.text,
          pageCount: outcome.pageCount,
          parser: outcome.parser,
          meta: outcome.meta,
        })
      );
      logger.info("cv_import.extracted", {
        importId: id,
        characters: outcome.meta.characterCount,
        pageCount: outcome.pageCount,
      });
    } else if (outcome.kind === "ocr_required") {
      unwrap(
        await finishCvImportWithoutText({
          workspaceId,
          id,
          status: "OCR_REQUIRED",
          errorCode: "OCR_REQUIRED",
          errorMessage: OCR_REQUIRED_MESSAGE,
          parser: outcome.parser,
          pageCount: outcome.pageCount,
          meta: outcome.meta,
        })
      );
      logger.info("cv_import.ocr_required", { importId: id, pageCount: outcome.pageCount });
    } else {
      await recordFailure(claimed, outcome.code, outcome.parser);
    }
  } catch (error) {
    // Anything unexpected: never leave the row stuck in PROCESSING.
    logger.error("cv_import.unexpected_error", {
      importId: id,
      errorName: error instanceof Error ? error.name : "unknown",
    });
    await finishCvImportWithoutText({
      workspaceId,
      id,
      status: "FAILED",
      errorCode: "EXTRACTION_FAILED",
      errorMessage: IMPORT_ERROR_MESSAGES.EXTRACTION_FAILED,
      parser: null,
      pageCount: null,
    });
  }
}

/**
 * Claim and process an existing import. `processed` is false when this call did
 * not win the claim (already processing elsewhere, finished, or not retryable),
 * in which case the current record is returned untouched.
 */
export async function processCvImport(
  workspaceId: string,
  id: string,
  deps: PipelineDeps = {}
): Promise<{ record: CvImportRecord; processed: boolean }> {
  const claimed = unwrap(await claimCvImportForProcessing(workspaceId, id));
  if (claimed) {
    await processClaimed(claimed, deps.storage ?? getDocumentStorage());
  }
  const record = unwrap(await getCvImport(workspaceId, id));
  if (!record) throw appErrors.notFound("Import not found.");
  return { record, processed: claimed !== null };
}

/** Validate, store and process an uploaded CV. */
export async function importCvDocument(
  input: ImportCvInput,
  deps: PipelineDeps = {}
): Promise<ImportCvResult> {
  const maxBytes = deps.maxBytes ?? getAppEnv().LGA_CV_MAX_UPLOAD_BYTES;
  const file = validateCvFile({
    filename: input.filename,
    declaredMimeType: input.declaredMimeType,
    bytes: input.bytes,
    maxBytes,
  });

  // Resolve storage before touching the database so an unconfigured deployment
  // fails closed without leaving a row that has no stored original.
  const storage = deps.storage ?? getDocumentStorage();

  // Idempotency: identical content already imported in this workspace.
  const existing = unwrap(await findCvImportByHash(input.workspaceId, file.sha256));
  if (existing) {
    const { record } = await processCvImport(input.workspaceId, existing.id, { storage });
    return { record, deduplicated: true };
  }

  const storageKey = buildStorageKey(input.workspaceId, file.kind);
  try {
    await storage.put(storageKey, input.bytes, { contentType: file.mimeType });
  } catch {
    logger.error("cv_import.storage_write_failed", { workspaceId: input.workspaceId });
    throw appErrors.upstream("The document could not be stored. Please try again.");
  }

  let created: { record: CvImportRecord; created: boolean };
  try {
    created = unwrap(
      await createCvImport({
        workspaceId: input.workspaceId,
        filename: file.filename,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        sha256: file.sha256,
        storageKey,
      })
    );
  } catch (error) {
    // No row points at the object: remove it rather than orphan it.
    await storage.delete(storageKey).catch(() => undefined);
    throw error;
  }

  if (!created.created) {
    // Lost a concurrent-upload race; keep the winner's object, drop ours.
    await storage.delete(storageKey).catch(() => undefined);
  }

  const { record } = await processCvImport(input.workspaceId, created.record.id, { storage });
  return { record, deduplicated: !created.created };
}

export type RetryOutcome = "reprocessed" | "already_extracted" | "in_progress" | "not_retryable";

export interface RetryCvImportResult {
  record: CvImportRecord;
  outcome: RetryOutcome;
}

/** Retry a failed extraction where safe. Never reprocesses finished imports. */
export async function retryCvImport(
  workspaceId: string,
  id: string,
  deps: PipelineDeps = {}
): Promise<RetryCvImportResult> {
  const current = unwrap(await getCvImport(workspaceId, id));
  if (!current) throw appErrors.notFound("Import not found.");

  if (current.status === "EXTRACTED") return { record: current, outcome: "already_extracted" };
  if (current.status === "PROCESSING") return { record: current, outcome: "in_progress" };
  if (current.status === "OCR_REQUIRED") return { record: current, outcome: "not_retryable" };
  if (current.status === "FAILED" && !isRetryableErrorCode(current.errorCode)) {
    return { record: current, outcome: "not_retryable" };
  }

  const { record, processed } = await processCvImport(workspaceId, id, deps);
  return { record, outcome: processed ? "reprocessed" : "in_progress" };
}

