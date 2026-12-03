// ---------------------------------------------------------------------------
// Symmetric encryption for provider credentials (server-side only)
// ---------------------------------------------------------------------------
// API keys and job-source secrets never reach the client and must never be
// readable from a database dump. This module encrypts them with AES-256-GCM using
// a 32-byte key from LGA_ENCRYPTION_KEY, and stores a self-describing envelope:
//
//   v1:<ivBase64>:<authTagBase64>:<ciphertextBase64>
//
// GCM provides both confidentiality and integrity: tampering with the stored
// blob makes decryption throw, so a corrupted key/record is detected rather than
// silently returning wrong data. A fresh random IV is used per encryption.
import "server-only";

import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

import { getAppEnv, isEncryptionKeyConfigured } from "@/lib/env/app";
import { AppError } from "@/lib/errors/app-error";
import { ERROR_CODES } from "@/lib/errors/error-codes";

const APP_ENV_HELP =
  "Set LGA_ENCRYPTION_KEY (openssl rand -base64 48) in server-side environment variables.";

function ensureKey(): Buffer {
  if (!isEncryptionKeyConfigured()) {
    throw new AppError({
      code: ERROR_CODES.VALIDATION_ERROR,
      message: "Encryption is not configured.",
      details: { help: APP_ENV_HELP },
    });
  }
  const env = getAppEnv();
  return keyFromPassphrase(env.LGA_ENCRYPTION_KEY!);
}

const ALGORITHM = "aes-256-gcm";
const VERSION = "v1";

/** Raw 32-byte key derived from the configured base64/hex passphrase. */
function keyFromPassphrase(passphrase: string): Buffer {
  // Accept base64 (standard or url-safe) or hex; otherwise hash to a stable key.
  const trimmed = passphrase.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, "hex");
  }
  try {
    const b64 = Buffer.from(trimmed, "base64");
    if (b64.length === 32) {
      return b64;
    }
  } catch {
    // fall through to hashing
  }
  return createHash("sha256").update(trimmed).digest();
}

export interface EncryptedSecret {
  ciphertext: string;
  hint: string;
}

/**
 * Encrypt a plaintext secret. Returns an envelope string safe to persist in the
 * database. The plaintext is never returned and never logged.
 */
export function encryptSecret(plaintext: string): string {
  const key = ensureKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${VERSION}:${iv.toString("base64")}:${tag.toString("base64")}:${ciphertext.toString("base64")}`;
}

/**
 * Decrypt an envelope produced by `encryptSecret`.
 * @throws {AppError} when the key is missing, the envelope is malformed, or the
 *   integrity check fails (wrong key or tampered data).
 */
export function decryptSecret(envelope: string): string {
  const parts = envelope.split(":");
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new AppError({
      code: ERROR_CODES.VALIDATION_ERROR,
      message: "Stored credential could not be decrypted.",
    });
  }
  const iv = Buffer.from(parts[1] as string, "base64");
  const tag = Buffer.from(parts[2] as string, "base64");
  const ciphertext = Buffer.from(parts[3] as string, "base64");
  const key = ensureKey();
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintext.toString("utf8");
}

/**
 * Build a display-safe hint for a secret (e.g. `sk-o…abcd`). Never exposes the
 * full value; used in the UI so users can confirm which key is stored.
 */
export function maskSecret(plaintext: string): string {
  if (plaintext.length <= 8) {
    return "••••••••";
  }
  return `${plaintext.slice(0, 4)}…${plaintext.slice(-4)}`;
}

/**
 * Encrypt a plaintext and return both the persisted envelope and the hint.
 * Centralizes the encryption + masking so no caller can accidentally persist a
 * plaintext or show the full key.
 */
export function sealSecret(plaintext: string): EncryptedSecret {
  return {
    ciphertext: encryptSecret(plaintext),
    hint: maskSecret(plaintext),
  };
}

/**
 * Constant-time comparison for opaque tokens (e.g. session/CSR values).
 */
export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) {
    return false;
  }
  return timingSafeEqual(ba, bb);
}