import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { AppError } from "@/lib/errors/app-error";
import { ERROR_CODES } from "@/lib/errors/error-codes";

import { getWorkspaceContext, type WorkspaceContext } from "./context";

/**
 * Workspace context for a server-rendered page. Without a valid session (and
 * outside open-access mode) it redirects to /login instead of rendering an
 * error, returning the user to `nextPath` after they sign in.
 */
export async function getPageWorkspaceContext(nextPath?: string): Promise<WorkspaceContext> {
  try {
    return await getWorkspaceContext(new Request("http://localhost", { headers: await headers() }));
  } catch (error) {
    if (error instanceof AppError && error.code === ERROR_CODES.UNAUTHENTICATED) {
      redirect(nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login");
    }
    throw error;
  }
}
