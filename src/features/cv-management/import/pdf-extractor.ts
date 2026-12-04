// ---------------------------------------------------------------------------
// PDF text extraction service
// ---------------------------------------------------------------------------
// Pure parsing: bytes in, structured outcome out. No database, storage or HTTP
// knowledge, so it is testable with real PDF fixtures. Never throws for bad
// documents - every failure becomes a typed `failed` outcome.
//
// Scanned PDFs: a PDF with no text layer extracts to (almost) nothing. If it
// contains raster images we report `ocr_required`; if it has neither text nor
// images it is simply empty (`EMPTY_DOCUMENT`). OCR itself is out of scope.
import {
  MAX_EXTRACTED_CHARS,
  MAX_PDF_PAGES,
  MIN_TEXT_CHARS,
  PDF_TIMEOUT_MS,
  type ExtractionOutcome,
  type ImportErrorCode,
} from "./constants";
import { countNonWhitespace, countWords, normalizeExtractedText } from "./text-normalize";
import { withTimeout, TimeoutError } from "./timeout";

export const PDF_PARSER_ID = "pdf-parse@2";

export interface PdfExtractOptions {
  maxPages?: number;
  maxChars?: number;
  timeoutMs?: number;
}

function classifyPdfError(error: unknown): { code: ImportErrorCode; retryable: boolean } {
  if (error instanceof TimeoutError) return { code: "EXTRACTION_TIMEOUT", retryable: true };
  const name = error instanceof Error ? error.name : "";
  if (name === "PasswordException") return { code: "PDF_ENCRYPTED", retryable: false };
  if (name === "InvalidPDFException" || name === "FormatError") {
    return { code: "PDF_INVALID", retryable: false };
  }
  return { code: "EXTRACTION_FAILED", retryable: true };
}

export async function extractPdfText(
  bytes: Buffer,
  options: PdfExtractOptions = {}
): Promise<ExtractionOutcome> {
  const maxPages = options.maxPages ?? MAX_PDF_PAGES;
  const maxChars = options.maxChars ?? MAX_EXTRACTED_CHARS;
  const timeoutMs = options.timeoutMs ?? PDF_TIMEOUT_MS;
  const started = Date.now();

  // pdf-parse mutates/consumes the buffer it is given, so hand it a copy.
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: new Uint8Array(bytes) });

  try {
    const result = await withTimeout(parser.getText({ first: maxPages }), timeoutMs);
    const warnings: string[] = [];
    const pageCount = result.total;
    if (pageCount > maxPages) {
      warnings.push(`Only the first ${maxPages} of ${pageCount} pages were read.`);
    }

    const pageTexts = result.pages.map((page) => page.text.trim());
    const emptyPageCount = pageTexts.filter((text) => countNonWhitespace(text) === 0).length;
    const normalized = normalizeExtractedText(pageTexts.join("\n\n"), maxChars);
    if (normalized.truncated) warnings.push("Extracted text was truncated to the size limit.");

    const meta = {
      characterCount: normalized.text.length,
      wordCount: countWords(normalized.text),
      truncated: normalized.truncated,
      warnings,
      durationMs: Date.now() - started,
      pagesParsed: pageTexts.length,
      emptyPageCount,
    };

    if (countNonWhitespace(normalized.text) >= MIN_TEXT_CHARS) {
      return { kind: "text", text: normalized.text, pageCount, parser: PDF_PARSER_ID, meta };
    }

    // Little or no text: scanned image, or genuinely blank?
    const hasImages = await detectImages(parser, maxPages, timeoutMs);
    if (hasImages) {
      return {
        kind: "ocr_required",
        pageCount,
        parser: PDF_PARSER_ID,
        meta: { ...meta, hasImages: true },
      };
    }
    return { kind: "failed", code: "EMPTY_DOCUMENT", retryable: false, parser: PDF_PARSER_ID, pageCount };
  } catch (error) {
    const { code, retryable } = classifyPdfError(error);
    return { kind: "failed", code, retryable, parser: PDF_PARSER_ID, pageCount: null };
  } finally {
    await parser.destroy().catch(() => undefined);
  }
}

/**
 * True when any page embeds a raster image of meaningful size. Image bytes are
 * not materialised - only their presence matters.
 */
async function detectImages(
  parser: InstanceType<typeof import("pdf-parse").PDFParse>,
  maxPages: number,
  timeoutMs: number
): Promise<boolean> {
  try {
    const images = await withTimeout(
      parser.getImage({ first: maxPages, imageThreshold: 80, imageBuffer: false, imageDataUrl: false }),
      timeoutMs
    );
    return images.pages.some((page) => page.images.length > 0);
  } catch {
    // If image inspection itself fails on a text-less PDF, the safest honest
    // answer is "OCR may be required" rather than "empty".
    return true;
  }
}
