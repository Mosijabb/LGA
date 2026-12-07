import { z } from "zod";

import { route, ok, fail } from "@/lib/api/handlers";
import { MIN_RECOVERY_AGE_MS, recoverStuckExecutions } from "@/lib/agent/runtime";
import { appErrors } from "@/lib/errors/app-error";

export const dynamic = "force-dynamic";

/** Upper bound only guards against absurd values (30 days). */
const MAX_RECOVERY_AGE_MS = 30 * 24 * 60 * 60 * 1000;

const schema = z.object({
  olderThanMs: z.coerce.number().int().min(MIN_RECOVERY_AGE_MS).max(MAX_RECOVERY_AGE_MS).optional(),
});

/**
 * POST /api/agent/recover — mark this workspace's executions that have been
 * PENDING/RUNNING for at least `olderThanMs` (min 5 minutes, default 10) as
 * FAILED. A younger execution can never be failed through this endpoint.
 */
export const POST = route(async ({ request, workspace }) => {
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body ?? {});
  if (!parsed.success) {
    return fail(
      appErrors.validation(
        `olderThanMs must be an integer between ${MIN_RECOVERY_AGE_MS} (5 minutes) and ${MAX_RECOVERY_AGE_MS}.`
      ),
      400
    );
  }

  const recovered = await recoverStuckExecutions({
    workspaceId: workspace.workspaceId,
    olderThanMs: parsed.data.olderThanMs,
  });

  return ok({ recovered, count: recovered.length });
});
