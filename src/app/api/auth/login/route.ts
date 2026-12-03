import { type NextRequest } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/db/prisma";
import { createSession, verifyPassword, serializeSessionCookie } from "@/lib/auth/session";
import { ok, fail, readJson } from "@/lib/api/handlers";
import { logger } from "@/lib/logger";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(256),
});

export async function POST(request: NextRequest) {
  try {
    const body = await readJson(request, loginSchema);
    if (!body) return fail(new Error("Invalid email or password."), 401);

    const user = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
    // Generic failure regardless of whether the account exists.
    if (!user || !user.passwordHash) {
      return fail(new Error("Invalid email or password."), 401);
    }
    if (!verifyPassword(body.password, user.passwordHash)) {
      logger.info("auth.login_failed", { email: body.email });
      return fail(new Error("Invalid email or password."), 401);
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
      { ip: request.headers.get("x-forwarded-for")?.split(",")[0], userAgent: request.headers.get("user-agent") }
    );

    return ok(
      { user: { id: user.id, email: user.email, name: user.name }, workspaceId: membership.workspaceId },
      { status: 200, headers: { "Set-Cookie": serializeSessionCookie(token) } }
    );
  } catch (error) {
    return fail(error);
  }
}