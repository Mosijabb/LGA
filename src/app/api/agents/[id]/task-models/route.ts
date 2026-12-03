import { z } from "zod";

import { route, ok, fail } from "@/lib/api/handlers";
import { setAgentTaskModel, getAgent } from "@/lib/db/repositories/agents";

export const dynamic = "force-dynamic";

const schema = z.object({
  task: z.string().min(1),
  modelId: z.string().min(1),
  fallbackModelIds: z.array(z.string()).optional(),
  enabled: z.boolean().optional(),
});

async function requireId(params: Promise<Record<string, string>> | undefined): Promise<string> {
  const resolved = await params;
  const id = resolved?.id;
  if (!id) {
    throw new Error("Missing agent id.");
  }
  return id;
}

export const POST = route(async ({ request, workspace, params }) => {
  const id = await requireId(params);
  const agent = await getAgent(workspace.workspaceId, id);
  if (!agent) {
    return fail({ message: "Agent not found." } as never, 404);
  }

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body ?? {});
  if (!parsed.success) {
    return fail({ message: "Invalid model config input." } as never, 400);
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
