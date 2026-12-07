// ---------------------------------------------------------------------------
// Workspace scoping helper
// ---------------------------------------------------------------------------
// Every user-owned query is filtered by a workspaceId. Repositories require an
// explicit `scope` (the workspace the caller operates within) so a query cannot
// accidentally cross tenant boundaries. This is the structural guard that keeps
// data isolation enforceable even before real authentication is introduced.
import "server-only";

import { prisma } from "@/lib/db/prisma";

export interface WorkspaceScope {
  workspaceId: string;
}

/** Build a consistent `where` fragment that always includes the workspace. */
export function workspaceWhere(workspaceId: string): { workspaceId: string } {
  return { workspaceId };
}

export { prisma };