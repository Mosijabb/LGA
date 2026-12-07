import "server-only";

import { headers } from "next/headers";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { ok, handleRouteError } from "@/lib/api/response";
import { logger } from "@/lib/logger";
import { loadAttentionData } from "@/app/(app)/home/attention-data";

export const dynamic = "force-dynamic";

/**
 * GET /api/attention: the same "Needs your attention" items Home shows
 * (applications ready to apply, documents awaiting approval, follow-ups due
 * within three days, failed automation runs). One loader serves both.
 */
export async function GET() {
  try {
    const ctx = await getWorkspaceContext(new Request("http://localhost", { headers: await headers() }));
    const items = await loadAttentionData(ctx.workspaceId, new Date());
    return ok({ items });
  } catch (err: unknown) {
    logger.error("Failed to fetch attention items", { error: err });
    // Pass the error itself: a sign-in error must stay a 401 (a plain string
    // would be normalized to a 500), and internal errors stay generic.
    return handleRouteError(err, { route: "/api/attention" });
  }
}
