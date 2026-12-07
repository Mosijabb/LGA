// ---------------------------------------------------------------------------
// Identity & workspace repository
// ---------------------------------------------------------------------------
// Handles User / Workspace / Membership. All access is workspace-scoped except
// user lookups by id/email, which are identity-level (a user may belong to many
// workspaces). `createWorkspaceForUser` establishes the OWNER membership used by
// the seed and by future account bootstrap.
import "server-only";

import { prisma } from "@/lib/db/prisma";
import { toDbError, type DbResult, ok, fail } from "@/lib/db/errors";
import type { MembershipRole } from "@prisma/client";

export interface CreateUserInput {
  email: string;
  name?: string | null;
  isDev?: boolean;
}

export interface CreateWorkspaceInput {
  name: string;
  isDev?: boolean;
}

export interface MembershipInput {
  workspaceId: string;
  userId: string;
  role?: MembershipRole;
}

export async function createUser(input: CreateUserInput): Promise<DbResult<{ id: string; email: string }>> {
  try {
    const user = await prisma.user.create({
      data: { email: input.email, name: input.name ?? null, isDev: input.isDev ?? false },
      select: { id: true, email: true },
    });
    return ok(user);
  } catch (error) {
    return fail(toDbError(error, { operation: "createUser" }));
  }
}

export async function findUserByEmail(email: string) {
  try {
    return await prisma.user.findUnique({ where: { email } });
  } catch (error) {
    throw toDbError(error, { operation: "findUserByEmail" });
  }
}

export async function findUserById(id: string) {
  try {
    return await prisma.user.findUnique({ where: { id } });
  } catch (error) {
    throw toDbError(error, { operation: "findUserById" });
  }
}

export async function createWorkspace(input: CreateWorkspaceInput): Promise<DbResult<{ id: string; name: string }>> {
  try {
    const workspace = await prisma.workspace.create({
      data: { name: input.name, isDev: input.isDev ?? false },
      select: { id: true, name: true },
    });
    return ok(workspace);
  } catch (error) {
    return fail(toDbError(error, { operation: "createWorkspace" }));
  }
}

export async function createMembership(input: MembershipInput): Promise<DbResult<{ id: string }>> {
  try {
    const membership = await prisma.membership.create({
      data: {
        workspaceId: input.workspaceId,
        userId: input.userId,
        role: input.role ?? "MEMBER",
      },
      select: { id: true },
    });
    return ok(membership);
  } catch (error) {
    return fail(toDbError(error, { operation: "createMembership" }));
  }
}

/**
 * Create a workspace and add a user as OWNER in a single transaction.
 * Used by the dev seed and by future account bootstrap.
 */
export async function createWorkspaceForUser(
  workspace: CreateWorkspaceInput,
  user: { id: string },
  role: MembershipRole = "OWNER"
): Promise<DbResult<{ workspaceId: string; membershipId: string }>> {
  try {
    const result = await prisma.$transaction(async (tx) => {
      const ws = await tx.workspace.create({
        data: { name: workspace.name, isDev: workspace.isDev ?? false },
        select: { id: true },
      });
      const membership = await tx.membership.create({
        data: { workspaceId: ws.id, userId: user.id, role },
        select: { id: true },
      });
      return { workspaceId: ws.id, membershipId: membership.id };
    });
    return ok(result);
  } catch (error) {
    return fail(toDbError(error, { operation: "createWorkspaceForUser" }));
  }
}

/**
 * List the workspaces a user belongs to, with membership role.
 */
export async function listMembershipsForUser(userId: string) {
  try {
    return await prisma.membership.findMany({
      where: { userId },
      include: { workspace: true },
      orderBy: { createdAt: "asc" },
    });
  } catch (error) {
    throw toDbError(error, { operation: "listMembershipsForUser" });
  }
}

export type { DbResult };