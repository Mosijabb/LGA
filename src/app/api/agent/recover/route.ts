import { route, ok, fail } from "@/lib/api/handlers";
import { recoverStuckExecutions } from "@/lib/agent/runtime";
import { z } from "zod";

export const dynamic = "force-dynamic";

const schema = z.object({
  olderThanMs: z.coerce.number().int().positive().optional(),
});

export const POST = route(async ({ request, workspace }) => {
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body ?? {});
  if (!parsed.success) {
    return fail({ message: "Invalid recovery request." } as never, 400);
  }

  const recovered = await recoverStuckExecutions({ olderThanMs: parsed.data.olderThanMs });

  return ok({
    recovered,
    count: recovered.length,
    workspaceId: workspace.workspaceId,
  });
});
