// ---------------------------------------------------------------------------
// Password hashing (scrypt, per-password salt)
// ---------------------------------------------------------------------------
// Kept free of `server-only` and Prisma so the account CLI (scripts/) can hash
// passwords with exactly the same parameters the login route verifies with.
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;

/** Minimum length accepted when an account password is set. */
export const MIN_PASSWORD_LENGTH = 12;

export interface HashPasswordOptions {
  salt?: string;
}

/** Hash a password with scrypt. Returns `salt:hash` in a single string. */
export function hashPassword(password: string, options: HashPasswordOptions = {}): string {
  const salt = options.salt ?? randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P });
  return `${salt}:${derived.toString("hex")}`;
}

/** Constant-time password verification against a stored `salt:hash`. */
export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hex] = stored.split(":");
  if (!salt || !hex) return false;
  const expected = Buffer.from(hex, "hex");
  const actual = scryptSync(password, salt, SCRYPT_KEYLEN, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P });
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/**
 * A well-formed hash of a random password. Verifying against it when an account
 * does not exist keeps the response time the same as for a wrong password, so
 * timing does not reveal which emails have accounts.
 */
export const DUMMY_PASSWORD_HASH = hashPassword(randomBytes(16).toString("hex"));
