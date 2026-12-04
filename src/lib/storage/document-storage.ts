// ---------------------------------------------------------------------------
// Document storage abstraction
// ---------------------------------------------------------------------------
// Binary documents (uploaded CVs) never live in PostgreSQL and never on the
// Vercel filesystem. They are stored behind this small interface so the provider
// can be swapped without touching feature code:
//
//   - `blob` : Vercel Blob with `access: "private"`. Durable. Used in production.
//   - `fs`   : local disk. Development and tests only. NOT durable on Vercel, so
//              it is refused when running on Vercel or in production.
//
// Callers only ever see opaque, server-generated keys. Provider URLs and
// filesystem paths are never returned to clients. If no durable provider is
// configured in production, `getDocumentStorage()` throws a "service disabled"
// error instead of silently falling back to temporary storage.
import "server-only";

import { promises as fs } from "node:fs";
import path from "node:path";

import { del, get, put } from "@vercel/blob";

import { getAppEnv } from "@/lib/env/app";
import { AppError, appErrors } from "@/lib/errors/app-error";
import { ERROR_CODES } from "@/lib/errors/error-codes";

export type DocumentStorageDriver = "blob" | "fs";

export interface DocumentStoragePutOptions {
  contentType: string;
}

export interface DocumentStorage {
  readonly driver: DocumentStorageDriver;
  /** True when objects survive process restarts and serverless instance recycling. */
  readonly durable: boolean;
  /** Persist bytes under a new key. Throws if the key already exists. */
  put(key: string, bytes: Buffer, options: DocumentStoragePutOptions): Promise<void>;
  /** Read an object, or `null` when it does not exist. */
  get(key: string): Promise<Buffer | null>;
  /** Delete an object. Deleting a missing object is not an error. */
  delete(key: string): Promise<void>;
}

const SAFE_KEY = /^[A-Za-z0-9][A-Za-z0-9._\-/]{0,255}$/;

function invalidKey(): AppError {
  return new AppError({ code: ERROR_CODES.INTERNAL_ERROR, message: "Invalid storage key.", expose: true });
}

/**
 * Reject any key that could escape the storage root or is not in the
 * server-generated shape. Keys are never derived from user filenames, so this is
 * defence in depth rather than the primary control.
 */
export function assertSafeStorageKey(key: string): void {
  if (
    !SAFE_KEY.test(key) ||
    key.includes("..") ||
    key.includes("//") ||
    key.endsWith("/") ||
    key.startsWith("/")
  ) {
    throw invalidKey();
  }
}

// --- Filesystem driver (development / tests) -------------------------------

export class FilesystemDocumentStorage implements DocumentStorage {
  readonly driver = "fs" as const;
  readonly durable = false;
  private readonly root: string;

  constructor(root: string) {
    this.root = path.resolve(root);
  }

  private resolve(key: string): string {
    assertSafeStorageKey(key);
    const full = path.resolve(this.root, key);
    if (full !== this.root && !full.startsWith(this.root + path.sep)) {
      throw invalidKey();
    }
    return full;
  }

  async put(key: string, bytes: Buffer): Promise<void> {
    const full = this.resolve(key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    // `wx` fails if the object exists: keys are unique and never overwritten.
    await fs.writeFile(full, bytes, { flag: "wx" });
  }

  async get(key: string): Promise<Buffer | null> {
    try {
      return await fs.readFile(this.resolve(key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    try {
      await fs.unlink(this.resolve(key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
}

// --- Vercel Blob driver (production) ---------------------------------------

export class VercelBlobDocumentStorage implements DocumentStorage {
  readonly driver = "blob" as const;
  readonly durable = true;

  constructor(private readonly token: string) {}

  async put(key: string, bytes: Buffer, options: DocumentStoragePutOptions): Promise<void> {
    assertSafeStorageKey(key);
    await put(key, bytes, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: options.contentType,
      token: this.token,
    });
  }

  async get(key: string): Promise<Buffer | null> {
    assertSafeStorageKey(key);
    const result = await get(key, { access: "private", token: this.token, useCache: false });
    if (!result || result.statusCode !== 200 || !result.stream) return null;
    return Buffer.from(await new Response(result.stream).arrayBuffer());
  }

  async delete(key: string): Promise<void> {
    assertSafeStorageKey(key);
    await del(key, { token: this.token });
  }
}

// --- Factory ----------------------------------------------------------------

/**
 * Resolve the configured storage driver. Fails closed: if only temporary storage
 * is available where durability is required, this throws rather than pretending
 * the file was stored permanently.
 */
/**
 * User-facing guidance for an unconfigured deployment. It names the setting to
 * change but never reveals a value, a path or an internal error.
 */
export const STORAGE_NOT_CONFIGURED_MESSAGE =
  "Document storage is not configured. Set BLOB_READ_WRITE_TOKEN (Vercel Blob) or LGA_STORAGE_DRIVER=fs for a self-hosted install, then redeploy or restart the app.";

export function getDocumentStorage(): DocumentStorage {
  const env = getAppEnv();
  // Vercel is always treated as production: its local filesystem is ephemeral.
  const onVercel = Boolean(process.env.VERCEL);
  // On Vercel, a configured Blob token always wins over a leftover `fs` setting.
  const requested =
    onVercel && env.BLOB_READ_WRITE_TOKEN
      ? "blob"
      : (env.LGA_STORAGE_DRIVER ?? (env.BLOB_READ_WRITE_TOKEN ? "blob" : undefined));

  if (requested === "blob") {
    if (!env.BLOB_READ_WRITE_TOKEN) {
      throw appErrors.serviceDisabled(STORAGE_NOT_CONFIGURED_MESSAGE);
    }
    return new VercelBlobDocumentStorage(env.BLOB_READ_WRITE_TOKEN);
  }

  // Local disk is acceptable for a self-hosted, single-user install. It is allowed
  // when explicitly selected with LGA_STORAGE_DRIVER=fs (even under `next start`),
  // or when no driver is set and the app is not running in production. It is
  // never used on Vercel, where it would be lost between invocations.
  if (!onVercel && (requested === "fs" || (requested === undefined && process.env.NODE_ENV !== "production"))) {
    return new FilesystemDocumentStorage(env.LGA_UPLOAD_ROOT);
  }

  throw appErrors.serviceDisabled(STORAGE_NOT_CONFIGURED_MESSAGE);
}
