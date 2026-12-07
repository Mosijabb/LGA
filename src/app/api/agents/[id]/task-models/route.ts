import { z } from "zod";

import { route, ok, fail } from "@/lib/api/handlers";
import { parseIdParam } from "@/lib/api/params";
import { appErrors } from "@/lib/errors/app-error";
import { setAgentTaskModel, getAgent } from "@/lib/db/repositories/agents";

export const dynamic = "force-dynamic";

const schema = z.object({
  task: z.string().min(1),
  modelId: z.string().min(1),
  fallbackModelIds: z.array(z.string()).optional(),
  enabled: z.boolean().optional(),
});

export const POST = route(async ({ request, workspace, params }) => {
  const id = await parseIdParam(params);
  const agent = await getAgent(workspace.workspaceId, id);
  if (!agent) {
    return fail(appErrors.notFound("Agent not found."), 404);
  }

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body ?? {});
  if (!parsed.success) {
    return fail(appErrors.validation("Invalid model config input."), 400);
  }

  const config = await setAgentTaskModel({
    agentId: agent.id,
    task: parsed.data.task,
    modelId: parsed.data.modelId,
    fallbackModelIds: parsed.data.fallbackModelIds ?? [],
    enabled: parsed.data.enabled ?? true,
  });

  return ok({ config });
});
