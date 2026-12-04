// ---------------------------------------------------------------------------
// CV import: shared constants and types (pure - safe to import anywhere)
// ---------------------------------------------------------------------------
// Milestone 2.2 reuses the existing `Upload` model. Its `UploadStatus` enum maps
// onto the import lifecycle as:
//
//   PENDING      -> "UPLOADED"  (original stored, not yet processed)
//   PROCESSING   -> extraction claimed by exactly one worker
//   EXTRACTED    -> text extracted and persisted
//   OCR_REQUIRED -> no extractable text layer (scanned image PDF)
//   FAILED       -> extraction failed; `errorCode` says why
//
// `READY` belongs to the legacy upload route and is never produced here.

export const CV_IMPORT_OWNER_TYPE = "CV_IMPORT";

export const PDF_MIME = "application/pdf";
export const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export type CvDocumentKind = "pdf" | "docx";

export const MIME_BY_KIND: Record<CvDocumentKind, string> = {
  pdf: PDF_MIME,
  docx: DOCX_MIME,
};

export const EXTENSION_BY_KIND: Record<CvDocumentKind, string> = {
  pdf: ".pdf",
  docx: ".docx",
};

/** Hard ceiling regardless of configuration. */
export const MAX_FILENAME_LENGTH = 255;

/** Vercel serverless functions reject request bodies above 4.5 MB. */
export const VERCEL_REQUEST_BODY_LIMIT_BYTES = 4_500_000;
/** Allowance for multipart framing around the file. */
export const MULTIPART_OVERHEAD_BYTES = 100_000;

/** Extraction limits (resource-exhaustion guards). */
export const MAX_PDF_PAGES = 40;
export const MAX_EXTRACTED_CHARS = 400_000;
export const PDF_TIMEOUT_MS = 25_000;
export const DOCX_TIMEOUT_MS = 15_000;
export const DOCX_MAX_ENTRIES = 1_000;
export const DOCX_MAX_UNCOMPRESSED_BYTES = 60 * 1024 * 1024;
export const DOCX_MAX_PART_BYTES = 30 * 1024 * 1024;

/** Fewer non-whitespace characters than this means "no usable text". */
export const MIN_TEXT_CHARS = 50;
/** With image content present, fewer chars per page than this suggests a scan. */
export const MIN_CHARS_PER_PAGE_WITH_IMAGES = 25;

/** A PROCESSING claim older than this is considered abandoned and reclaimable. */
export const STALE_PROCESSING_MS = 5 * 60 * 1000;
export const MAX_PROCESSING_ATTEMPTS = 5;

export type ImportErrorCode =
  | "PDF_ENCRYPTED"
  | "PDF_INVALID"
  | "DOCX_INVALID"
  | "DOCX_TOO_LARGE"
  | "EMPTY_DOCUMENT"
  | "EXTRACTION_TIMEOUT"
  | "STORAGE_MISSING"
  | "STORAGE_READ_FAILED"
  | "EXTRACTION_FAILED";

/** Failures worth retrying: transient, not a property of the file itself. */
export const RETRYABLE_ERROR_CODES: readonly ImportErrorCode[] = [
  "EXTRACTION_TIMEOUT",
  "STORAGE_READ_FAILED",
  "EXTRACTION_FAILED",
];

export function isRetryableErrorCode(code: string | null | undefined): boolean {
  return RETRYABLE_ERROR_CODES.includes(code as ImportErrorCode);
}

/** Safe, user-facing message per error code. Never contains document content. */
export const IMPORT_ERROR_MESSAGES: Record<ImportErrorCode, string> = {
  PDF_ENCRYPTED:
    "This PDF is password-protected. Remove the password and upload it again.",
  PDF_INVALID: "This PDF is damaged or not a valid PDF file.",
  DOCX_INVALID: "This DOCX file is damaged or not a valid Word document.",
  DOCX_TOO_LARGE: "This DOCX expands to an unsafe size and was not processed.",
  EMPTY_DOCUMENT: "No text was found in this document.",
  EXTRACTION_TIMEOUT: "Reading this document took too long. You can retry.",
  STORAGE_MISSING: "The stored file could not be found. Please upload it again.",
  STORAGE_READ_FAILED: "The stored file could not be read. You can retry.",
  EXTRACTION_FAILED: "The document could not be read. You can retry.",
};

export const OCR_REQUIRED_MESSAGE =
  "This PDF appears to be a scanned image with no text layer. OCR is not available yet, so no text was extracted.";

/** Non-sensitive technical metadata persisted with an extraction. */
export interface ExtractionMeta {
  characterCount: number;
  wordCount: number;
  truncated: boolean;
  warnings: string[];
  durationMs: number;
  pagesParsed?: number;
  emptyPageCount?: number;
  hasImages?: boolean;
}

export type ExtractionOutcome =
  | {
      kind: "text";
      text: string;
      pageCount: number | null;
      parser: string;
      meta: ExtractionMeta;
    }
  | {
      kind: "ocr_required";
      pageCount: number | null;
      parser: string;
      meta: ExtractionMeta;
    }
  | {
      kind: "failed";
      code: ImportErrorCode;
      retryable: boolean;
      parser: string | null;
      pageCount: number | null;
    };
