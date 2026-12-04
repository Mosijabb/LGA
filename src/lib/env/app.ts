// ---------------------------------------------------------------------------
// Application infrastructure environment (server-side only)
// ---------------------------------------------------------------------------
// These variables are required to run the full LGA application: a key used to
// encrypt provider credentials at rest, a session signing secret, a filesystem
// root for uploaded documents and a bootstrap admin identity for first-run
// onboarding. They are read only in server code and never shipped to the client.
import "server-only";

import { z } from "zod";

/**
 * Encryption/session configuration.
 *
 * `LGA_ENCRYPTION_KEY` must be a 32-byte key supplied as base64 (44 chars with
 * padding) or 64 hex characters. It is used with AES-256-GCM to encrypt provider
 * and job-source API keys before they touch the database.
 *
 * `LGA_SESSION_SECRET` signs the opaque session cookie. It must be distinct from
 * the encryption key so a key compromise of one does not compromise the other.
 *
 * Neither value is a fallback to a shared default: if they are missing, secure
 * operations fail closed rather than silently weakening protection.
 */
const appEnvSchema = z.object({
  LGA_ENCRYPTION_KEY: z
    .string()
    .min(16, "LGA_ENCRYPTION_KEY must be at least 32 base64 characters / 64 hex characters.")
    .optional(),
  LGA_SESSION_SECRET: z.string().min(32, "LGA_SESSION_SECRET must be at least 32 characters.").optional(),
  LGA_UPLOAD_ROOT: z.string().default(".lga/uploads"),
  /// Bootstrap admin used by the one-time onboarding/development flow. In
  /// production, prefer creating the first account through the signup flow;
  /// these values let an operator provision the initial owner deterministically.
  LGA_ADMIN_EMAIL: z.string().email().optional(),
  LGA_ADMIN_PASSWORD: z.string().min(12).optional(),
  /// When "true", the app seeds a local development user/workspace on boot.
  LGA_SEED_DEV: z
    .enum(["true", "false", "1", "0"])
    .default("false")
    .transform((v) => v === "true" || v === "1"),
  /// Filesystem root for generated PDF/DOCX exports and uploaded CVs.
  LGA_DATA_DIR: z.string().default(".lga/data"),
  /// Document storage driver for CV imports. `blob` = Vercel Blob (durable,
  /// required on Vercel); `fs` = local disk (self-hosted installs; never used on
  /// Vercel). When unset: `blob` if BLOB_READ_WRITE_TOKEN is present, otherwise
  /// `fs` outside production, otherwise storage is reported as unconfigured
  /// (fail closed). Set `LGA_STORAGE_DRIVER=fs` to use local disk under `next start`.
  LGA_STORAGE_DRIVER: z.enum(["blob", "fs"]).optional(),
  /// Vercel Blob read/write token (server-only). Required for the `blob` driver.
  BLOB_READ_WRITE_TOKEN: z.string().min(1).optional(),
  /// Same token under the `LGA_` prefix, as Vercel names it when the store was connected with that prefix.
  LGA_READ_WRITE_TOKEN: z.string().min(1).optional(),
  /// Maximum accepted CV upload size in bytes (default 10 MB).
  LGA_CV_MAX_UPLOAD_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .max(100 * 1024 * 1024)
    .default(10 * 1024 * 1024),
});

export type AppEnv = z.infer<typeof appEnvSchema>;

const parseAppEnv = (input: NodeJS.ProcessEnv): AppEnv => {
  const result = appEnvSchema.safeParse({
    LGA_ENCRYPTION_KEY: input.LGA_ENCRYPTION_KEY?.trim(),
    LGA_SESSION_SECRET: input.LGA_SESSION_SECRET?.trim(),
    LGA_UPLOAD_ROOT: input.LGA_UPLOAD_ROOT?.trim(),
    LGA_DATA_DIR: input.LGA_DATA_DIR?.trim(),
    LGA_STORAGE_DRIVER: input.LGA_STORAGE_DRIVER?.trim() || undefined,
    // Vercel's Blob integration can name the token `<PREFIX>_READ_WRITE_TOKEN`;
    // accept the `LGA_` prefixed name as a fallback.
    BLOB_READ_WRITE_TOKEN:
      input.BLOB_READ_WRITE_TOKEN?.trim() || input.LGA_READ_WRITE_TOKEN?.trim() || undefined,
    LGA_READ_WRITE_TOKEN: input.LGA_READ_WRITE_TOKEN?.trim() || undefined,
    LGA_CV_MAX_UPLOAD_BYTES: input.LGA_CV_MAX_UPLOAD_BYTES?.trim() || undefined,
    LGA_ADMIN_EMAIL: input.LGA_ADMIN_EMAIL?.trim(),
    LGA_ADMIN_PASSWORD: input.LGA_ADMIN_PASSWORD?.trim(),
    LGA_SEED_DEV: input.LGA_SEED_DEV,
  });
  if (!result.success) {
    // Fail closed with a clear, non-sensitive message.
    const issue = result.error.issues[0];
    throw new Error(`Invalid LGA environment: ${issue?.path?.join(".") ?? "configuration"} — ${issue?.message ?? "unknown"}`);
  }
  return result.data;
};

let cached: AppEnv | null = null;

/** Lazily resolve and cache the application environment. */
export function getAppEnv(): AppEnv {
  if (!cached) {
    cached = parseAppEnv(process.env);
  }
  return cached;
}

/** Clear the cached environment. Intended for tests that stub `process.env`. */
export function resetAppEnvCacheForTests(): void {
  cached = null;
}

/** True when the encryption key is configured (required for provider secrets). */
export function isEncryptionKeyConfigured(): boolean {
  return Boolean(process.env.LGA_ENCRYPTION_KEY?.trim());
}

/** True when the session secret is configured (required for secure sessions). */
export function isSessionSecretConfigured(): boolean {
  return Boolean(process.env.LGA_SESSION_SECRET?.trim());
}

export const APP_ENV_KEY_HELP =
  "Generate with: openssl rand -base64 48 (encryption key) and openssl rand -hex 32 (session secret).";