// ---------------------------------------------------------------------------
// Workspace context resolution
// ---------------------------------------------------------------------------
// Server-side helper that resolves the current session to a workspace-scoped
// context. All feature code must obtain its workspaceId from here (or from an
// equivalent session-derived source) so queries can never be cross-tenant via
// user input.
import "server-only";

import { prisma } from "@/lib/db/prisma";
import { resolveSession, type SessionContext } from "@/lib/auth/session";
import { appErrors } from "@/lib/errors/app-error";
import type { MembershipRole } from "@prisma/client";

export interface WorkspaceContext extends Omit<SessionContext, "workspaceId"> {
  workspaceId: string;
  membershipRole: MembershipRole | null;
  workspaceName: string | null;
}

/** Resolve the session + its role/workspace name, or throw unauthenticated. */
export async function getWorkspaceContext(request: Request): Promise<WorkspaceContext> {
  const token = (await import("@/lib/auth/session")).tokenFromCookieHeader(request.headers.get("cookie"));
  const session = await resolveSession(token);
  if (!session) {
    throw appErrors.unauthenticated("Please sign in to continue.");
  }
  const membership = session.workspaceId
    ? await prisma.membership.findFirst({
        where: { workspaceId: session.workspaceId, userId: session.user.id },
        select: { role: true },
      })
    : null;
  const workspace = session.workspaceId
    ? await prisma.workspace.findUnique({ where: { id: session.workspaceId }, select: { name: true } })
    : null;
  if (!session.workspaceId) {
    throw appErrors.unauthenticated("Please sign in to continue.");
  }
  return {
    ...session,
    workspaceId: session.workspaceId,
    membershipRole: membership?.role ?? null,
    workspaceName: workspace?.name ?? null,
  };
}

/** Resolve the user's most recent workspace (used at onboarding). */
export async function listWorkspacesForUser(userId: string) {
  return prisma.membership.findMany({
    where: { userId },
    include: { workspace: { select: { id: true, name: true, isDev: true } } },
    orderBy: { createdAt: "asc" },
  });
}