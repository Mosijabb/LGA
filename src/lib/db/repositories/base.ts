/**
 * Base repository pattern for workspace-scoped Prisma models.
 *
 * All repositories are workspace-scoped: every method takes a `workspaceId`
 * and enforces it in every query, so cross-tenant data access is impossible
 * by construction. Prisma errors are normalized via `toDbError` and returned
 * as `DbResult` — route handlers decide whether to return a 4xx or 5xx.
 */

import "server-only";

import { toDbError, type DbResult } from "@/lib/db/errors";

/**
 * Execute a Prisma operation and normalize any error into a `DbResult`.
 * Use this inside repository methods to keep error handling consistent.
 */
export async function dbCall<T>(
  fn: () => Promise<T>,
  context: Record<string, unknown> = {}
): Promise<DbResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data };
  } catch (error) {
    return { ok: false, error: toDbError(error, context) };
  }
}

/**
 * Workspace-scoped filter applied to every query.
 */
export function workspaceFilter(workspaceId: string) {
  return { workspaceId };
}