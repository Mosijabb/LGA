// ---------------------------------------------------------------------------
// API serialisation for CV imports (pure)
// ---------------------------------------------------------------------------
// The only shape clients ever see. It carries no storage key, no provider URL,
// and no extracted text (text has its own endpoint).
import type { CvImportRecord } from "@/lib/db/repositories/cv-import";

import { isRetryableErrorCode } from "./constants";

export interface CvImportDto {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  /** UploadStatus: PENDING (uploaded) | PROCESSING | EXTRACTED | OCR_REQUIRED | FAILED. */
  status: string;
  pageCount: number | null;
  parser: string | null;
  characterCount: number | null;
  wordCount: number | null;
  warnings: string[];
  extractedAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  attemptCount: number;
  /** True when a retry may succeed (transient failure). */
  retryable: boolean;
  /** True when the PDF has no text layer and OCR would be needed. */
  ocrRequired: boolean;
  createdAt: string;
  updatedAt: string;
}

function readMeta(meta: unknown): { characterCount: number | null; wordCount: number | null; warnings: string[] } {
  const record = typeof meta === "object" && meta !== null && !Array.isArray(meta) ? (meta as Record<string, unknown>) : {};
  return {
    characterCount: typeof record.characterCount === "number" ? record.characterCount : null,
    wordCount: typeof record.wordCount === "number" ? record.wordCount : null,
    warnings: Array.isArray(record.warnings) ? record.warnings.filter((w): w is string => typeof w === "string") : [],
  };
}

export function serializeCvImport(record: CvImportRecord): CvImportDto {
  const meta = readMeta(record.extractionMeta);
  return {
    id: record.id,
    filename: record.filename,
    mimeType: record.mimeType,
    sizeBytes: record.sizeBytes,
    status: record.status,
    pageCount: record.pageCount,
    parser: record.parser,
    characterCount: meta.characterCount,
    wordCount: meta.wordCount,
    warnings: meta.warnings,
    extractedAt: record.extractedAt ? record.extractedAt.toISOString() : null,
    errorCode: record.errorCode,
    errorMessage: record.errorMessage,
    attemptCount: record.attemptCount,
    retryable: record.status === "FAILED" && isRetryableErrorCode(record.errorCode),
    ocrRequired: record.status === "OCR_REQUIRED",
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}
