import { getWorkspaceContext } from "@/lib/workspace/context";
import { ok, fail } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";

export async function GET(request: Request) {
  try {
    // Reuse the shared workspace resolution (cached after the first request) so this
    // route never does more queries than a page load needs.
    const ctx = await getWorkspaceContext(request);
    if (!ctx.workspaceId) return fail(appErrors.unauthenticated("Please sign in to continue."), 401);

    // `ok()` already returns the JSON response; wrapping it again in
    // NextResponse.json() serialized the Response object as `{}`.
    return ok({
      user: ctx.user,
      workspaceId: ctx.workspaceId,
      workspaceName: ctx.workspaceName,
      role: ctx.membershipRole,
    });
  } catch (error) {
    return fail(error);
  }
}