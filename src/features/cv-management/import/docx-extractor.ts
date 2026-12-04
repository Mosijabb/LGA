// ---------------------------------------------------------------------------
// DOCX text extraction service
// ---------------------------------------------------------------------------
// Pure parsing: bytes in, structured outcome out. Uses Mammoth (already a project
// dependency) to convert WordprocessingML to semantic HTML, then flattens that
// to structured plain text:
//   - headings        -> "# " / "## " ... prefixed lines
//   - paragraphs      -> separated by blank lines
//   - list items      -> "- " prefixed lines
//   - table rows      -> one line per row, cells joined by " | "
// Visual formatting is intentionally not reproduced. Mammoth never executes
// macros or embedded content; images are discarded (never decoded).
import mammoth from "mammoth";

import {
  DOCX_MAX_ENTRIES,
  DOCX_MAX_PART_BYTES,
  DOCX_MAX_UNCOMPRESSED_BYTES,
  DOCX_TIMEOUT_MS,
  MAX_EXTRACTED_CHARS,
  MIN_TEXT_CHARS,
  type ExtractionOutcome,
  type ImportErrorCode,
} from "./constants";
import { countNonWhitespace, countWords, normalizeExtractedText } from "./text-normalize";
import { TimeoutError, withTimeout } from "./timeout";
import { inspectZip, looksLikeDocx } from "./zip-inspect";

export const DOCX_PARSER_ID = "mammoth@1";

export interface DocxExtractOptions {
  maxChars?: number;
  timeoutMs?: number;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeEntities(input: string): string {
  return input.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, body: string) => {
    if (body.startsWith("#")) {
      const code = body.startsWith("#x") ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    }
    return NAMED_ENTITIES[body] ?? match;
  });
}

function stripTags(fragment: string): string {
  return decodeEntities(fragment.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""));
}

function oneLine(fragment: string): string {
  return stripTags(fragment).replace(/\s*\n\s*/g, " ").trim();
}

/** Flatten Mammoth's well-formed HTML to structured plain text. */
export function htmlToStructuredText(html: string): string {
  const blocks: string[] = [];
  const blockPattern = /<(h[1-6]|p|ul|ol|table)\b[^>]*>([\s\S]*?)<\/\1>/gi;

  for (const match of html.matchAll(blockPattern)) {
    const tag = (match[1] ?? "").toLowerCase();
    const inner = match[2] ?? "";

    if (/^h[1-6]$/.test(tag)) {
      const text = stripTags(inner).trim();
      if (text) blocks.push(`${"#".repeat(Number(tag[1]))} ${text}`);
    } else if (tag === "p") {
      const text = stripTags(inner).trim();
      if (text) blocks.push(text);
    } else if (tag === "ul" || tag === "ol") {
      const items = [...inner.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)]
        .map((item) => oneLine(item[1] ?? ""))
        .filter(Boolean);
      if (items.length > 0) blocks.push(items.map((item) => `- ${item}`).join("\n"));
    } else {
      const rows = [...inner.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)]
        .map((row) =>
          [...(row[1] ?? "").matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)]
            .map((cell) => oneLine(cell[1] ?? ""))
            .join(" | ")
        )
        .filter((row) => row.replace(/[\s|]/g, "") !== "");
      if (rows.length > 0) blocks.push(rows.join("\n"));
    }
  }
  return blocks.join("\n\n");
}

function failed(code: ImportErrorCode, retryable: boolean): ExtractionOutcome {
  return { kind: "failed", code, retryable, parser: DOCX_PARSER_ID, pageCount: null };
}

export async function extractDocxText(
  bytes: Buffer,
  options: DocxExtractOptions = {}
): Promise<ExtractionOutcome> {
  const maxChars = options.maxChars ?? MAX_EXTRACTED_CHARS;
  const timeoutMs = options.timeoutMs ?? DOCX_TIMEOUT_MS;
  const started = Date.now();

  // Re-check the archive here as well: this service must be safe even when called
  // without the upload validator (e.g. a retry reading from storage).
  const zip = inspectZip(bytes, {
    maxEntries: DOCX_MAX_ENTRIES,
    maxTotalUncompressedBytes: DOCX_MAX_UNCOMPRESSED_BYTES,
    maxEntryUncompressedBytes: DOCX_MAX_PART_BYTES,
  });
  if (!zip.ok) {
    const unsafe =
      zip.reason === "TOO_LARGE" || zip.reason === "TOO_MANY_ENTRIES" || zip.reason === "ZIP64";
    return failed(unsafe ? "DOCX_TOO_LARGE" : "DOCX_INVALID", false);
  }
  if (!looksLikeDocx(zip.entries)) return failed("DOCX_INVALID", false);

  try {
    const result = await withTimeout(
      mammoth.convertToHtml(
        { buffer: bytes },
        { convertImage: mammoth.images.imgElement(() => Promise.resolve({ src: "" })) }
      ),
      timeoutMs
    );

    const warnings = [...new Set(result.messages.map((message) => message.type))].map(
      (type) => `Parser reported ${type} messages.`
    );
    const normalized = normalizeExtractedText(htmlToStructuredText(result.value), maxChars);
    if (normalized.truncated) warnings.push("Extracted text was truncated to the size limit.");

    if (countNonWhitespace(normalized.text) < MIN_TEXT_CHARS) {
      return failed("EMPTY_DOCUMENT", false);
    }

    return {
      kind: "text",
      text: normalized.text,
      // DOCX has no fixed pagination without rendering; do not invent a count.
      pageCount: null,
      parser: DOCX_PARSER_ID,
      meta: {
        characterCount: normalized.text.length,
        wordCount: countWords(normalized.text),
        truncated: normalized.truncated,
        warnings,
        durationMs: Date.now() - started,
      },
    };
  } catch (error) {
    return error instanceof TimeoutError
      ? failed("EXTRACTION_TIMEOUT", true)
      : failed("DOCX_INVALID", false);
  }
}

