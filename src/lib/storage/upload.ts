import "server-only";

import { createHash } from "crypto";
import { promises as fs } from "fs";
import path from "path";

import mammoth from "mammoth";

import { getAppEnv } from "@/lib/env/app";

// pdf-parse (ESM build) does not expose a default export; load it dynamically
// and resolve the callable export at runtime.
async function loadPdfParse() {
  const mod = await import("pdf-parse");
  const fn = (mod as { default?: unknown }).default ?? mod;
  return fn as (buf: Buffer) => Promise<{ text: string }>;
}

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

/** Extract text content from uploaded bytes. Returns null when extraction fails or the format is unsupported. */
export async function extractText(bytes: Buffer, mime: MimeKind): Promise<string | null> {
  if (isTextMime(mime)) return bytes.toString("utf8");
  try {
    if (mime === "application/pdf") {
      const parsePdf = await loadPdfParse();
      const data = await parsePdf(bytes);
      return data.text ?? null;
    }
    if (mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
      const { value } = await mammoth.extractRawText({ buffer: bytes });
      return value ?? null;
    }
  } catch {
    // Extraction failures are non-fatal: the upload is still stored, just without text.
    return null;
  }
  return null;
}