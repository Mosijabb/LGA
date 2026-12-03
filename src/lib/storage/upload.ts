import { createHash } from "crypto";
import { promises as fs } from "fs";
import path from "path";

import { getAppEnv } from "@/lib/env/app";

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB

export type MimeKind = "text/plain" | "text/markdown" | "text/csv" | "application/pdf" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document" | "application/octet-stream";

export function mimeKind(filename: string): MimeKind {
  const ext = path.extname(filename).toLowerCase();
  switch (ext) {
    case ".txt": return "text/plain";
    case ".md": return "text/markdown";
    case ".csv": return "text/csv";
    case ".pdf": return "application/pdf";
    case ".docx": return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    default: return "application/octet-stream";
  }
}

export function isTextMime(mime: MimeKind) {
  return mime === "text/plain" || mime === "text/markdown" || mime === "text/csv";
}

export async function ensureUploadRoot() {
  const root = getAppEnv().LGA_UPLOAD_ROOT;
  await fs.mkdir(root, { recursive: true });
}

/** Persist bytes under a deterministic content-addressed key, returning the storage key + sha256. */
export async function storeBytes(bytes: Buffer, filename: string): Promise<{ storageKey: string; sha256: string; sizeBytes: number }> {
  await ensureUploadRoot();
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const ext = path.extname(filename).toLowerCase();
  const storageKey = `${sha256.slice(0, 16)}/${sha256}${ext}`;
  const fullPath = path.join(getAppEnv().LGA_UPLOAD_ROOT, storageKey);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, bytes);
  return { storageKey, sha256, sizeBytes: bytes.length };
}

export async function readBytes(storageKey: string): Promise<Buffer> {
  return fs.readFile(path.join(getAppEnv().LGA_UPLOAD_ROOT, storageKey));
}

/** Extract text content from uploaded bytes (text-based formats only). Returns null for binary formats that require an external parser. */
export async function extractText(bytes: Buffer, mime: MimeKind): Promise<string | null> {
  if (isTextMime(mime)) return bytes.toString("utf8");
  // PDF/DOCX parsing requires an optional dependency (e.g. pdf-parse / mammoth). Not wired
  // into LGA yet to avoid pulling heavy parsing deps into the client/server bundle.
  return null;
}