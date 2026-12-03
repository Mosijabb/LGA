import { NextResponse } from "next/server";

import { resolveSession, tokenFromCookieHeader } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { ok, fail } from "@/lib/api/handlers";

export async function GET(request: Request) {
  try {
    const token = tokenFromCookieHeader(request.headers.get("cookie"));
    const session = await resolveSession(token);
    if (!session) return fail(new Error("UNAUTHENTICATED"), 401);

    const membership = session.workspaceId
      ? await prisma.membership.findFirst({ where: { workspaceId: session.workspaceId, userId: session.user.id } })
      : null;
    const workspace = session.workspaceId
      ? await prisma.workspace.findUnique({ where: { id: session.workspaceId }, select: { name: true } })
      : null;

    return NextResponse.json(
      ok({
        user: session.user,
        workspaceId: session.workspaceId,
        workspaceName: workspace?.name ?? null,
        role: membership?.role ?? null,
      })
    );
  } catch (error) {
    return fail(error);
  }
}