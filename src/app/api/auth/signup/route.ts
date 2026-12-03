import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/db/prisma";
import { hashPassword, createSession, serializeSessionCookie } from "@/lib/auth/session";
import { ok, fail, readJson } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";

const signupSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(12, "Use a password of at least 12 characters.").max(256),
  name: z.string().min(1).max(120).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await readJson(request, signupSchema);
    if (!body) return fail(new Error("Invalid email or password."), 400);

    const existing = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
    if (existing) return fail(appErrors.validation("An account with this email already exists."));

    const user = await prisma.user.create({
      data: {
        email: body.email.toLowerCase(),
        name: body.name ?? null,
        passwordHash: hashPassword(body.password),
      },
      select: { id: true, email: true, name: true },
    });

    const workspace = await prisma.workspace.create({ data: { name: "My Workspace" } });
    await prisma.membership.create({ data: { workspaceId: workspace.id, userId: user.id, role: "OWNER" } });

    const { token } = await createSession(user, workspace.id, {
      ip: request.headers.get("x-forwarded-for")?.split(",")[0],
      userAgent: request.headers.get("user-agent"),
    });

    return NextResponse.json(ok({ user, workspaceId: workspace.id }), {
      status: 201,
      headers: { "Set-Cookie": serializeSessionCookie(token) },
    });
  } catch (error) {
    return fail(error);
  }
}