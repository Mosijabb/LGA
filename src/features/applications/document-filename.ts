// ---------------------------------------------------------------------------
// Safe download filenames for generated documents (pure)
// ---------------------------------------------------------------------------
// Titles can contain punctuation, unicode dashes and employer names. The result
// is ASCII-only, lowercase, free of path separators and quotes, and length-capped.
const MAX_BASE_LENGTH = 80;

/** Build a portable filename like `tailored-cv-acme-v2.md` (or `.pdf`) from a title and version. */
export function safeFilename(title: string, version: number, extension: "md" | "pdf" = "md"): string {
  const base = title
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, MAX_BASE_LENGTH)
    .replace(/-+$/g, "");
  return `${base || "document"}-v${version}.${extension}`;
}
