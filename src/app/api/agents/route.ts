import { z } from "zod";

import { route, ok, fail } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";
import { createAgent, listAgentsByWorkspace, listAgentTaskModels } from "@/lib/db/repositories/agents";

const createSchema = z.object({
  name: z.string().min(1).max(100),
  instructions: z.string().optional(),
});

export const dynamic = "force-dynamic";

export const GET = route(async ({ workspace }) => {
  const agents = await listAgentsByWorkspace(workspace.workspaceId);
  // Attach each agent's task-specific model overrides.
  const agentsWithConfigs = await Promise.all(
    agents.map(async (agent) => ({
      ...agent,
      taskModels: await listAgentTaskModels(agent.id),
    }))
  );
  return ok({ agents: agentsWithConfigs });
});

export const POST = route(async ({ request, workspace }) => {
  const body = await request.json().catch(() => null);
  const parsed = createSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return fail(appErrors.validation("Invalid agent input."), 400);
  }

  const agent = await createAgent({
    workspaceId: workspace.workspaceId,
    name: parsed.data.name,
    instructions: parsed.data.instructions ?? "",
  });

  return ok({ agent }, { status: 201 });
});
