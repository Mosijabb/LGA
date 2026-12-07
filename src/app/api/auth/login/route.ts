import { type NextRequest } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/db/prisma";
import { createSession, serializeSessionCookie } from "@/lib/auth/session";
import { DUMMY_PASSWORD_HASH, verifyPassword } from "@/lib/auth/password";
import { clearLoginFailures, isLoginThrottled, recordLoginFailure } from "@/lib/auth/login-throttle";
import { appErrors } from "@/lib/errors/app-error";
import { ok, fail, readJson } from "@/lib/api/handlers";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

const loginSchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(1).max(256),
});

const INVALID = "Invalid email or password.";

function clientIp(request: NextRequest): string | null {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || null;
}

/**
 * POST /api/auth/login — email + password sign-in.
 *
 * Generic failure message whether or not the account exists (and the same
 * scrypt cost either way), DB-backed throttling per account and per IP, and an
 * httpOnly session cookie on success. There is no public sign-up: accounts are
 * created with `npm run user:create`.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await readJson(request, loginSchema);
    if (!body) return fail(appErrors.unauthenticated(INVALID), 401);

    const email = body.email.toLowerCase();
    const ip = clientIp(request);

    if (await isLoginThrottled(email, ip)) {
      logger.warn("auth.login_throttled", { ip });
      return fail(appErrors.rateLimit("Too many sign-in attempts. Wait 15 minutes and try again."), 429);
    }

    const user = await prisma.user.findUnique({ where: { email } });
    const valid = verifyPassword(body.password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
    if (!user || !user.passwordHash || !valid) {
      await recordLoginFailure(email, ip, user?.id);
      logger.info("auth.login_failed", { ip });
      return fail(appErrors.unauthenticated(INVALID), 401);
    }

    let membership = await prisma.membership.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: { workspaceId: true },
    });
    if (!membership) {
      const created = await prisma.workspace.create({ data: { name: "My Workspace" } });
      membership = await prisma.membership.create({
        data: { workspaceId: created.id, userId: user.id, role: "OWNER" },
        select: { workspaceId: true },
      });
    }

    const { token } = await createSession(
      { id: user.id, email: user.email, name: user.name },
      membership.workspaceId,
      { ip, userAgent: request.headers.get("user-agent") }
    );
    await clearLoginFailures(email);

    return ok(
      { user: { id: user.id, email: user.email, name: user.name }, workspaceId: membership.workspaceId },
      { status: 200, headers: { "Set-Cookie": serializeSessionCookie(token) } }
    );
  } catch (error) {
    return fail(error);
  }
}
