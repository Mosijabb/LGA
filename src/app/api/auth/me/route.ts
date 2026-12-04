import { NextResponse } from "next/server";

import { getWorkspaceContext } from "@/lib/workspace/context";
import { ok, fail } from "@/lib/api/handlers";

export async function GET(request: Request) {
  try {
    // Reuse the shared workspace resolution (cached after the first request) so this
    // route never does more queries than a page load needs.
    const ctx = await getWorkspaceContext(request);
    if (!ctx.workspaceId) return fail(new Error("UNAUTHENTICATED"), 401);

    return NextResponse.json(
      ok({
        user: ctx.user,
        workspaceId: ctx.workspaceId,
        workspaceName: ctx.workspaceName,
        role: ctx.membershipRole,
      })
    );
  } catch (error) {
    return fail(error);
  }
}