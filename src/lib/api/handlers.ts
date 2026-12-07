// ---------------------------------------------------------------------------
// Route-handler helpers: session auth, JSON responses, error normalization.
// ---------------------------------------------------------------------------
import type { NextRequest, NextResponse } from "next/server";

import type { SessionContext } from "@/lib/auth/session";
import { getWorkspaceContext, type WorkspaceContext } from "@/lib/workspace/context";
import { AppError, appErrors } from "@/lib/errors/app-error";
import { fail, ok } from "./response";
import { ERROR_CODES } from "@/lib/errors/error-codes";

export interface ApiContext {
  request: NextRequest;
  session: SessionContext;
  workspace: WorkspaceContext;
}

/**
 * Authenticate a request and load the workspace context.
 * Returns a ready context or a `NextResponse` error to return directly.
 */
export async function authed(request: NextRequest): Promise<{ context: ApiContext } | { error: NextResponse }> {
  try {
    const workspace = await getWorkspaceContext(request);
    const workspaceId = workspace.workspaceId;
    if (!workspaceId) {
      return { error: fail(appErrors.unauthenticated("Please sign in to continue."), 401) };
    }
    const session: SessionContext = {
      user: workspace.user,
      workspaceId,
      sessionId: workspace.sessionId,
    };
    const workspaceCtx: WorkspaceContext = { ...workspace, workspaceId };
    return { context: { request, session, workspace: workspaceCtx } };
  } catch (error) {
    return { error: fail(error) };
  }
}

// `ok` and `fail` live in ./response (one implementation; `fail` always hides
// internal messages). Re-exported here for route handlers.
export { ok, fail };

/** Wrap a route handler so errors are normalized and never leaked. */
export function route(
  handler: (ctx: ApiContext & { params?: Promise<Record<string, string>> }) => Promise<Response>
) {
  return async (
    request: NextRequest,
    { params }: { params?: Promise<Record<string, string>> } = {}
  ) => {
    try {
      const authedResult = await authed(request);
      if ("error" in authedResult) {
        return authedResult.error;
      }
      return await handler({ ...authedResult.context, params });
    } catch (error) {
      return fail(error);
    }
  };
}

/** Parse a JSON body safely. */
export async function readJson<T>(request: NextRequest, schema?: { safeParse: (v: unknown) => { success: boolean; data?: T; error?: unknown } }): Promise<T | null> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return null;
  }
  if (schema) {
    const result = schema.safeParse(raw);
    if (!result.success) {
      throw new AppError({ code: ERROR_CODES.VALIDATION_ERROR, message: "Invalid request body." });
    }
    return result.data as T;
  }
  return raw as T;
}

export { ERROR_CODES };
