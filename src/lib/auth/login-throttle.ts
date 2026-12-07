import "server-only";

// ---------------------------------------------------------------------------
// Login throttling
// ---------------------------------------------------------------------------
// Failed sign-ins are recorded as AuditEvent rows (action PERMISSION_DENIED,
// target "auth.login:<sha256(email)>", metadata.ip). Counting them in the
// database works across serverless instances, unlike an in-memory counter,
// and needs no schema change. Emails are stored hashed, never in plain text.
import { createHash } from "node:crypto";

import { prisma } from "@/lib/db/prisma";

export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
/** Failed attempts allowed per account in the window. */
export const MAX_FAILURES_PER_ACCOUNT = 8;
/** Failed attempts allowed per IP address in the window (covers spraying many emails). */
export const MAX_FAILURES_PER_IP = 30;

const TARGET_PREFIX = "auth.login:";

function accountTarget(email: string): string {
  return TARGET_PREFIX + createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

/** True when this account or IP has too many recent failures. */
export async function isLoginThrottled(email: string, ip: string | null, now = new Date()): Promise<boolean> {
  const since = new Date(now.getTime() - LOGIN_WINDOW_MS);
  const [byAccount, byIp] = await Promise.all([
    prisma.auditEvent.count({
      where: { action: "PERMISSION_DENIED", target: accountTarget(email), createdAt: { gte: since } },
    }),
    ip
      ? prisma.auditEvent.count({
          where: {
            action: "PERMISSION_DENIED",
            target: { startsWith: TARGET_PREFIX },
            createdAt: { gte: since },
            metadata: { path: ["ip"], equals: ip },
          },
        })
      : Promise.resolve(0),
  ]);
  return byAccount >= MAX_FAILURES_PER_ACCOUNT || byIp >= MAX_FAILURES_PER_IP;
}

/** Record one failed sign-in. Never throws: throttling must not break login. */
export async function recordLoginFailure(email: string, ip: string | null, userId?: string | null): Promise<void> {
  await prisma.auditEvent
    .create({
      data: {
        action: "PERMISSION_DENIED",
        target: accountTarget(email),
        actorUserId: userId ?? null,
        metadata: { kind: "login_failed", ip },
      },
    })
    .catch(() => undefined);
}

/** Forget failures for an account after a successful sign-in. */
export async function clearLoginFailures(email: string): Promise<void> {
  await prisma.auditEvent
    .deleteMany({ where: { action: "PERMISSION_DENIED", target: accountTarget(email) } })
    .catch(() => undefined);
}
