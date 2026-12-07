// ---------------------------------------------------------------------------
// Application document validator (pure)
// ---------------------------------------------------------------------------
// Checks a tailored CV or cover letter before it is sent. Ported from the
// job-search-agent validator (validate_documents.py + cvdocs.py), whose rules
// came from its COVER_LETTER.md and QUALITY_CONTROL.md manuals.
//
// Errors (the document should not be sent as is):
//  - factual cross-check: every e-mail, phone number, DOI, ORCID iD,
//    LinkedIn/GitHub/ORCID URL and year in the document must occur in the
//    Master CV (the current year is allowed, for letter dates). A cheap guard
//    against fabricated contact details, publications and dates.
//  - markup artefacts in the rendered text (`R&D;`, `&amp;`, `&lt;`, `&gt;`,
//    a literal `**`): un-rendered or double-escaped markup.
//  - prohibited AI-sounding phrases (COVER_LETTER.md §5.1).
// Warnings (review before sending):
//  - editor notes copied from the Master CV ("verify ... before external use").
//  - a cover letter over 400 words (COVER_LETTER.md §7; it will not fit on one page).
//
// The checks run on the rendered plain text (see document-markdown.ts), i.e.
// what the reader of the exported PDF sees.
import { documentPlainText } from "./document-markdown";

export type ValidatedDocumentKind = "TAILORED_CV" | "COVER_LETTER";

export interface DocumentValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

/** Prohibited AI-sounding expressions (job-search-agent COVER_LETTER.md §5.1). */
export const PROHIBITED_PHRASES: readonly string[] = [
  "In today's rapidly evolving landscape",
  "sincere enthusiasm",
  "ideal candidate",
  "perfect fit",
  "thrilled to apply",
  "passionate about innovation",
  "excited about the opportunity",
  "considering my application",
  "attached CV for review",
  "looking forward to hearing from you",
  "aligns perfectly",
  "extensive background",
  "uniquely positioned",
  "would be delighted",
  "significant impact",
];

/** Notes to the editor in a master CV, not claims for an employer. */
export const INTERNAL_NOTE_PATTERNS: readonly string[] = [
  "before external use",
  "verify (?:exact|jurisdiction|application)",
  "Scholar-exported",
  "must not be counted",
  "should be matched to the requirements",
  "Distinguish direct hands-on",
  "confirm current proficiency",
  "needs checking",
  "compare with diploma",
  "not presented here",
];

/** Rendering artefacts that indicate un-escaped or double-escaped markup. */
export const ARTEFACT_PATTERNS: ReadonlyArray<{ label: string; pattern: RegExp }> = [
  { label: "R&D;", pattern: /R&D;/ },
  { label: "&amp;", pattern: /&amp;/ },
  { label: "&lt;", pattern: /&lt;/ },
  { label: "&gt;", pattern: /&gt;/ },
  { label: "**", pattern: /\*\*/ },
];

/** COVER_LETTER.md §7: maximum 400 words. */
export const COVER_LETTER_MAX_WORDS = 400;

function normalizeQuotes(text: string): string {
  return text.replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"');
}

export function findProhibited(text: string): string[] {
  const low = normalizeQuotes(text).toLowerCase();
  return PROHIBITED_PHRASES.filter((phrase) => low.includes(phrase.toLowerCase()));
}

export function findInternalNotes(text: string): string[] {
  const flat = text.replace(/\s+/g, " ");
  return INTERNAL_NOTE_PATTERNS.filter((pattern) => new RegExp(pattern, "i").test(flat));
}

export function findArtefacts(text: string): string[] {
  return ARTEFACT_PATTERNS.filter(({ pattern }) => pattern.test(text)).map(({ label }) => label);
}

export interface FactualMismatch {
  kind: "email" | "doi" | "orcid" | "url" | "phone" | "year";
  value: string;
}

const IDENTIFIER_PATTERNS: ReadonlyArray<{ kind: FactualMismatch["kind"]; pattern: RegExp }> = [
  { kind: "email", pattern: /[\w.+-]+@[\w-]+\.[\w.]+/g },
  { kind: "doi", pattern: /10\.\d{4,9}\/[^\s,;]+[^\s,;.]/g },
  { kind: "orcid", pattern: /\b\d{4}-\d{4}-\d{4}-\d{3}[\dX]\b/g },
  { kind: "url", pattern: /\b(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com|github\.com|orcid\.org)\/[\w/-]+/g },
];

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

function uniqueMatches(text: string, pattern: RegExp): string[] {
  return [...new Set(text.match(pattern) ?? [])];
}

/**
 * Identifiers and years present in the document but absent from the master CV
 * (and from `allowedText`, e.g. the job's own title and company).
 */
export function factualMismatches(
  text: string,
  masterText: string,
  options: { today?: Date; allowedText?: string } = {}
): FactualMismatch[] {
  const today = options.today ?? new Date();
  const reference = `${masterText}\n${options.allowedText ?? ""}`.replace(/\s+/g, " ");
  const flatDoc = text.replace(/\s+/g, " ");
  const referenceDigits = digitsOnly(reference);
  const problems: FactualMismatch[] = [];

  for (const { kind, pattern } of IDENTIFIER_PATTERNS) {
    for (const raw of uniqueMatches(flatDoc, pattern)) {
      // A sentence-final full stop is punctuation, not part of the identifier.
      const value = kind === "email" ? raw.replace(/\.+$/, "") : raw;
      if (!reference.includes(value)) problems.push({ kind, value });
    }
  }
  for (const phone of uniqueMatches(flatDoc, /\+\d[\d ()-]{7,}\d/g)) {
    if (!referenceDigits.includes(digitsOnly(phone))) problems.push({ kind: "phone", value: phone });
  }
  const referenceYears = new Set(reference.match(/\b(?:19|20)\d{2}\b/g) ?? []);
  const currentYear = String(today.getFullYear());
  for (const year of [...new Set(flatDoc.match(/\b(?:19|20)\d{2}\b/g) ?? [])].sort()) {
    if (!referenceYears.has(year) && year !== currentYear) problems.push({ kind: "year", value: year });
  }
  return problems;
}

const MISMATCH_LABEL: Record<FactualMismatch["kind"], string> = {
  email: "E-mail",
  doi: "DOI",
  orcid: "ORCID iD",
  url: "Profile URL",
  phone: "Phone number",
  year: "Year",
};

function wordCount(text: string): number {
  return text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

/**
 * Validate the plain text of a document. `masterText` is the Master CV as text
 * (see `masterCvToText`); without it the factual cross-check is skipped and a
 * warning says so.
 */
export function validateDocumentText(input: {
  text: string;
  kind: ValidatedDocumentKind;
  masterText: string | null;
  /** Text the document may quote besides the Master CV (job title, company, location). */
  allowedText?: string;
  today?: Date;
}): DocumentValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const { text } = input;

  if (!text.trim()) errors.push("The document is empty.");

  if (input.masterText === null) {
    warnings.push("No Master CV to check facts against.");
  } else {
    for (const { kind, value } of factualMismatches(text, input.masterText, {
      today: input.today,
      allowedText: input.allowedText,
    })) {
      errors.push(`${MISMATCH_LABEL[kind]} not in your Master CV: ${value}`);
    }
  }
  for (const artefact of findArtefacts(text)) errors.push(`Markup artefact in the text: "${artefact}"`);
  for (const phrase of findProhibited(text)) errors.push(`Prohibited phrase: "${phrase}"`);
  for (const note of findInternalNotes(text)) {
    warnings.push(`Editor note copied from the Master CV ("${note}"): review before sending.`);
  }
  if (input.kind === "COVER_LETTER") {
    const words = wordCount(text);
    if (words > COVER_LETTER_MAX_WORDS) {
      warnings.push(`The cover letter has ${words} words; keep it under ${COVER_LETTER_MAX_WORDS} so it fits on one page.`);
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}

/** Validate a stored (Markdown) document as it will be rendered. */
export function validateDocument(input: {
  content: string;
  kind: ValidatedDocumentKind;
  masterText: string | null;
  allowedText?: string;
  today?: Date;
}): DocumentValidation {
  const { content, ...rest } = input;
  return validateDocumentText({ ...rest, text: documentPlainText(content) });
}

/** Narrow a stored document kind to one the validator knows (null otherwise). */
export function asValidatedKind(kind: string): ValidatedDocumentKind | null {
  return kind === "TAILORED_CV" || kind === "COVER_LETTER" ? kind : null;
}

/**
 * Flatten Master CV content (structured or carried-forward legacy keys) into the
 * reference text for the factual cross-check: every string, number and date.
 */
export function masterCvToText(content: unknown): string {
  const out: string[] = [];
  const visit = (value: unknown, depth: number): void => {
    if (value === null || value === undefined || depth > 8) return;
    if (typeof value === "string") {
      if (value.trim()) out.push(value);
    } else if (typeof value === "number") {
      out.push(String(value));
    } else if (value instanceof Date) {
      if (!Number.isNaN(value.getTime())) out.push(value.toISOString());
    } else if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
    } else if (typeof value === "object") {
      for (const item of Object.values(value as Record<string, unknown>)) visit(item, depth + 1);
    }
  };
  visit(content, 0);
  return out.join("\n");
}
