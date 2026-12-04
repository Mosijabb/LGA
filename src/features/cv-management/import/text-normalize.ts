// ---------------------------------------------------------------------------
// Extracted-text normalisation (pure)
// ---------------------------------------------------------------------------
// Makes raw parser output safe and tidy for storage:
//  - PostgreSQL text columns cannot hold NUL bytes or lone UTF-16 surrogates, so
//    both are removed/replaced (an unnormalised PDF can otherwise fail the insert).
//  - Line endings and Unicode spaces are unified.
//  - Paragraph boundaries (blank lines) are preserved; runs of blank lines are
//    collapsed to one.

const LONE_SURROGATE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;

export interface NormalizedText {
  text: string;
  truncated: boolean;
}

export function normalizeExtractedText(raw: string, maxChars: number): NormalizedText {
  let text = raw
    .replace(LONE_SURROGATE, "\uFFFD")
    .normalize("NFC")
    .replace(/\r\n?|\u2028|\u2029/g, "\n")
    .replace(/\t/g, " ")
    .replace(/[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g, " ")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(CONTROL_CHARS, "")
    .replace(/[ ]+\n/g, "\n")
    .replace(/\n[ ]+/g, "\n")
    .replace(/[ ]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  let truncated = false;
  if (text.length > maxChars) {
    text = text.slice(0, maxChars).replace(LONE_SURROGATE, "").trimEnd();
    truncated = true;
  }
  return { text, truncated };
}

/** Count of non-whitespace characters - the measure used for "is there text?". */
export function countNonWhitespace(text: string): number {
  return text.replace(/\s+/g, "").length;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}
