// ---------------------------------------------------------------------------
// Workspace context resolution
// ---------------------------------------------------------------------------
// Server-side helper that resolves the current session to a workspace-scoped
// context. All feature code must obtain its workspaceId from here (or from an
// equivalent session-derived source) so queries can never be cross-tenant via
// user input.
import "server-only";

import { prisma } from "@/lib/db/prisma";
import { resolveSession, tokenFromCookieHeader, type SessionContext } from "@/lib/auth/session";
import { appErrors } from "@/lib/errors/app-error";
import type { MembershipRole } from "@prisma/client";

export interface WorkspaceContext extends Omit<SessionContext, "workspaceId"> {
  workspaceId: string;
  membershipRole: MembershipRole | null;
  workspaceName: string | null;
}

const SHARED_WORKSPACE_EMAIL = "shared@lagomium.local";
const SHARED_WORKSPACE_NAME = "Shared Workspace";

/** Production running on Vercel also reports this even when NODE_ENV is not "production". */
function isProduction(): boolean {
  return process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
}

/**
 * Open-access mode (login removed). Requests without a valid session resolve to
 * one shared dev workspace instead of failing. Disable with LGA_SHARED_WORKSPACE=false.
 *
 * In production the shared fallback is always disabled: open-access mode is a
 * development affordance, and every visitor must authenticate.
 */
function sharedWorkspaceEnabled(): boolean {
  if (isProduction()) return false;
  return process.env.LGA_SHARED_WORKSPACE !== "false";
}

/**
 * The shared identity is created once and then never changes, so it is cached per
 * server instance. This removes three database round trips from every page load in
 * open-access mode. A cold instance simply re-reads it from the database.
 */
let sharedContextCache: WorkspaceContext | null = null;

async function getOrCreateSharedWorkspace(): Promise<WorkspaceContext> {
  if (sharedContextCache) return sharedContextCache;
  const resolved = await resolveSharedWorkspace();
  sharedContextCache = resolved;
  return resolved;
}

async function resolveSharedWorkspace(): Promise<WorkspaceContext> {
  // Fast path: the shared user and workspace already exist. Reading first avoids a
  // write (user upsert) on every request, which was a large share of page latency.
  const found = await prisma.user.findUnique({
    where: { email: SHARED_WORKSPACE_EMAIL },
    select: { id: true, email: true, name: true },
  });
  const user =
    found ??
    (await prisma.user.upsert({
      where: { email: SHARED_WORKSPACE_EMAIL },
      update: {},
      create: { email: SHARED_WORKSPACE_EMAIL, name: "Shared User", isDev: true },
      select: { id: true, email: true, name: true },
    }));

  const existing = await prisma.membership.findFirst({
    where: { userId: user.id, role: "OWNER", workspace: { isDev: true } },
    include: { workspace: { select: { id: true, name: true } } },
  });
  if (existing) {
    return {
      user,
      workspaceId: existing.workspace.id,
      sessionId: "shared-workspace",
      membershipRole: existing.role,
      workspaceName: existing.workspace.name,
    };
  }

  const workspace = await prisma.workspace.create({
    data: { name: SHARED_WORKSPACE_NAME, isDev: true },
    select: { id: true, name: true },
  });
  const created = await prisma.membership.create({
    data: { workspaceId: workspace.id, userId: user.id, role: "OWNER" },
    select: { role: true },
  });

  return {
    user,
    workspaceId: workspace.id,
    sessionId: "shared-workspace",
    membershipRole: created.role,
    workspaceName: workspace.name,
  };
}

/** Resolve the session + its role/workspace name, or throw unauthenticated. */
export async function getWorkspaceContext(request: Request): Promise<WorkspaceContext> {
  const token = tokenFromCookieHeader(request.headers.get("cookie"));
  const session = await resolveSession(token);
  if (!session || !session.workspaceId) {
    if (sharedWorkspaceEnabled()) {
      return getOrCreateSharedWorkspace();
    }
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