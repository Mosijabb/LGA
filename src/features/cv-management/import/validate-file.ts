// ---------------------------------------------------------------------------
// Upload validation (pure)
// ---------------------------------------------------------------------------
// The browser-supplied MIME type and filename are untrusted hints. A file is
// accepted only when ALL of these agree:
//   1. the extension is .pdf or .docx,
//   2. the leading bytes (signature) match that format,
//   3. any declared MIME type is empty/generic or matches the detected format,
//   4. the size is within the configured limit.
// The detected type - never the declared one - is what gets stored.
import { createHash } from "node:crypto";
import path from "node:path";

import { appErrors } from "@/lib/errors/app-error";

import {
  DOCX_MAX_ENTRIES,
  DOCX_MAX_PART_BYTES,
  DOCX_MAX_UNCOMPRESSED_BYTES,
  EXTENSION_BY_KIND,
  MAX_FILENAME_LENGTH,
  MIME_BY_KIND,
  type CvDocumentKind,
} from "./constants";
import { inspectZip, looksLikeDocx } from "./zip-inspect";

export interface ValidatedCvFile {
  kind: CvDocumentKind;
  /** MIME type derived from the file signature. */
  mimeType: string;
  /** Sanitised original filename, kept as metadata only. */
  filename: string;
  sizeBytes: number;
  sha256: string;
}

export interface ValidateCvFileInput {
  filename: string;
  declaredMimeType: string | null | undefined;
  bytes: Buffer;
  maxBytes: number;
}

const GENERIC_MIME_TYPES = new Set(["", "application/octet-stream", "binary/octet-stream"]);

/** Keep only a safe display name: no directories, control chars, or overlong names. */
export function sanitizeFilename(raw: string): string {
  const base = raw.replace(/\\/g, "/").split("/").pop() ?? "";
  const cleaned = base.replace(/[\u0000-\u001F\u007F-\u009F]/g, "").replace(/\s+/g, " ").trim();
  const limited = cleaned.length > MAX_FILENAME_LENGTH ? cleaned.slice(-MAX_FILENAME_LENGTH) : cleaned;
  return limited === "" || limited === "." || limited === ".." ? "document" : limited;
}

function kindFromExtension(filename: string): CvDocumentKind | null {
  const ext = path.extname(filename).toLowerCase();
  if (ext === EXTENSION_BY_KIND.pdf) return "pdf";
  if (ext === EXTENSION_BY_KIND.docx) return "docx";
  return null;
}

/** Detect the real format from content. Returns null for anything unsupported. */
export function detectKindFromBytes(bytes: Buffer): CvDocumentKind | null {
  if (bytes.length >= 5 && bytes.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  if (bytes.length >= 4 && bytes.readUInt32LE(0) === 0x04034b50) {
    const zip = inspectZip(bytes, {
      maxEntries: DOCX_MAX_ENTRIES,
      maxTotalUncompressedBytes: Number.MAX_SAFE_INTEGER,
      maxEntryUncompressedBytes: Number.MAX_SAFE_INTEGER,
    });
    if (zip.ok && looksLikeDocx(zip.entries)) return "docx";
  }
  return null;
}

export function sha256Hex(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Validate an uploaded CV. Throws a user-safe `AppError` (400/413) on rejection.
 * Messages never echo document content.
 */
export function validateCvFile(input: ValidateCvFileInput): ValidatedCvFile {
  const filename = sanitizeFilename(input.filename);

  if (input.bytes.length === 0) {
    throw appErrors.validation("The uploaded file is empty.");
  }
  if (input.bytes.length > input.maxBytes) {
    const mb = Math.floor(input.maxBytes / (1024 * 1024));
    throw appErrors.payloadTooLarge(`The file is too large. The limit is ${mb} MB.`);
  }

  const extensionKind = kindFromExtension(filename);
  if (!extensionKind) {
    if (path.extname(filename).toLowerCase() === ".doc") {
      throw appErrors.validation(
        "Legacy .doc files are not supported. Save the CV as .docx or .pdf and upload it again."
      );
    }
    throw appErrors.validation("Unsupported file type. Upload a PDF (.pdf) or Word (.docx) file.");
  }

  const detected = detectKindFromBytes(input.bytes);
  if (!detected || detected !== extensionKind) {
    throw appErrors.validation(
      "The file content does not match its extension. Upload a genuine PDF or DOCX file."
    );
  }

  const declared = (input.declaredMimeType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (!GENERIC_MIME_TYPES.has(declared) && declared !== MIME_BY_KIND[detected]) {
    throw appErrors.validation("The declared file type does not match the file content.");
  }

  if (detected === "docx") {
    const zip = inspectZip(input.bytes, {
      maxEntries: DOCX_MAX_ENTRIES,
      maxTotalUncompressedBytes: DOCX_MAX_UNCOMPRESSED_BYTES,
      maxEntryUncompressedBytes: DOCX_MAX_PART_BYTES,
    });
    if (!zip.ok) {
      throw appErrors.validation(
        zip.reason === "TOO_LARGE" || zip.reason === "TOO_MANY_ENTRIES" || zip.reason === "ZIP64"
          ? "This DOCX expands to an unsafe size and was rejected."
          : "This DOCX file is damaged or not a valid Word document."
      );
    }
  }

  return {
    kind: detected,
    mimeType: MIME_BY_KIND[detected],
    filename,
    sizeBytes: input.bytes.length,
    sha256: sha256Hex(input.bytes),
  };
}
