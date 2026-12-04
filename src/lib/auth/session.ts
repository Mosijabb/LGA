// ---------------------------------------------------------------------------
// Authentication: server-side sessions with opaque, hashed tokens
// ---------------------------------------------------------------------------
// Authentication is deliberate and secure-by-default:
//  - Credentials are checked against a hashed password (scrypt via node:crypto).
//  - A successful login creates a server-side `Session` row and sets an opaque,
//    httpOnly, SameSite=Lax, Secure (in production) cookie. The cookie holds only
//    the random token; the database stores its SHA-256 hash, so a database leak
//    cannot be replayed as a session.
//  - Sessions expire and can be revoked. The workspace a user acts in is taken
//    from the session, never from a request parameter, which is what enforces
//    workspace isolation.
//  - Passwords are never logged. Login failures return a generic message to
//    avoid disclosing whether an account exists.
import "server-only";

import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

import { prisma } from "@/lib/db/prisma";
import { AppError, appErrors } from "@/lib/errors/app-error";
import { ERROR_CODES } from "@/lib/errors/error-codes";
import { isSessionSecretConfigured } from "@/lib/env/app";

const SESSION_COOKIE = "lga_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
/** Minimum gap between `lastUsedAt` writes, so reads do not each cost a write. */
const LAST_USED_WRITE_INTERVAL_MS = 60 * 1000;
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;

// --- Password hashing (scrypt, per-password salt) ---------------------------

export interface HashPasswordOptions {
  salt?: string;
}

/** Hash a password with scrypt. Returns `salt:hash` in a single string. */
export function hashPassword(password: string, options: HashPasswordOptions = {}): string {
  const salt = options.salt ?? randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return `${salt}:${derived.toString("hex")}`;
}

/** Constant-time password verification against a stored `salt:hash`. */
export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hex] = stored.split(":");
  if (!salt || !hex) {
    return false;
  }
  const expected = Buffer.from(hex, "hex");
  const actual = scryptSync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

// --- Session tokens ---------------------------------------------------------

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
}

export interface SessionContext {
  user: SessionUser;
  workspaceId: string | null;
  sessionId: string;
}

const COOKIE_MAX_AGE = Math.floor(SESSION_TTL_MS / 1000);

/**
 * Create a session for a user, bound to a workspace (the workspace they act in).
 * Returns the plain token (to be placed in the cookie) and the stored session id.
 */
export async function createSession(
  user: SessionUser,
  workspaceId: string | null,
  meta: { ip?: string | null; userAgent?: string | null } = {}
): Promise<{ token: string; sessionId: string }> {
  if (!isSessionSecretConfigured()) {
    throw new AppError({
      code: ERROR_CODES.VALIDATION_ERROR,
      message: "Sessions are not configured.",
      details: { help: "Set LGA_SESSION_SECRET (openssl rand -hex 32)." },
    });
  }

  const token = randomBytes(32).toString("base64url");
  const session = await prisma.session.create({
    data: {
      tokenHash: hashToken(token),
      userId: user.id,
      workspaceId,
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ? meta.userAgent.slice(0, 500) : null,
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    },
    select: { id: true },
  });
  return { token, sessionId: session.id };
}

/** Look up a session from its raw token, updating `lastUsedAt`. Null if invalid/expired. */
export async function resolveSession(token: string | null | undefined): Promise<SessionContext | null> {
  if (!token) {
    return null;
  }
  const tokenHash = hashToken(token);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: { user: { select: { id: true, email: true, name: true } } },
  });
  if (!session) {
    return null;
  }
  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  // Touch `lastUsedAt` at most once a minute. Writing it on every request added a
  // database round trip to each page load without improving session security.
  const lastUsed = session.lastUsedAt?.getTime() ?? 0;
  if (Date.now() - lastUsed > LAST_USED_WRITE_INTERVAL_MS) {
    await prisma.session
      .update({ where: { id: session.id }, data: { lastUsedAt: new Date() } })
      .catch(() => undefined);
  }
  return {
    user: session.user,
    workspaceId: session.workspaceId,
    sessionId: session.id,
  };
}

/** Revoke a session by token (logout). */
export async function revokeSession(token: string | null | undefined): Promise<void> {
  if (!token) {
    return;
  }
  await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } }).catch(() => undefined);
}

/** Revoke all sessions for a user (e.g. password change). */
export async function revokeUserSessions(userId: string): Promise<void> {
  await prisma.session.deleteMany({ where: { userId } });
}

// --- Request/cookie helpers (used by route handlers and server actions) ------

export const SESSION_COOKIE_NAME = SESSION_COOKIE;

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  };
}

export function serializeSessionCookie(token: string): string {
  const opts = sessionCookieOptions();
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=${opts.path}; HttpOnly; SameSite=${opts.sameSite}; Max-Age=${opts.maxAge}${opts.secure ? "; Secure" : ""}`;
}

export function serializeClearedSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

/** Extract the session token from a `Cookie` header string. */
export function tokenFromCookieHeader(header: string | null | undefined): string | null {
  if (!header) {
    return null;
  }
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) {
      continue;
    }
    if (part.slice(0, idx).trim() === SESSION_COOKIE) {
      const value = part.slice(idx + 1).trim();
      return value ? decodeURIComponent(value) : null;
    }
  }
  return null;
}

/** Get the current session for a Request, or throw an unauthenticated AppError. */
export async function requireSession(request: Request): Promise<SessionContext> {
  const token = tokenFromCookieHeader(request.headers.get("cookie"));
  const context = await resolveSession(token);
  if (!context) {
    throw appErrors.unauthenticated("Please sign in to continue.");
  }
  return context;
}

/** Require a session with a bound workspace (enforces a single active workspace). */
export async function requireWorkspaceSession(
  request: Request
): Promise<SessionContext & { workspaceId: string }> {
  const context = await requireSession(request);
  if (!context.workspaceId) {
    throw new AppError({
      code: ERROR_CODES.FORBIDDEN,
      message: "This account has no active workspace.",
    });
  }
  return context as SessionContext & { workspaceId: string };
}
