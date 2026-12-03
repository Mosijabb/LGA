import { z } from "zod";

import { route, ok, fail } from "@/lib/api/handlers";
import { getAgent, updateAgent, listAgentTaskModels } from "@/lib/db/repositories/agents";

const patchSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  instructions: z.string().optional(),
  status: z.enum(["ACTIVE", "PAUSED", "ARCHIVED"]).optional(),
});

export const dynamic = "force-dynamic";

async function requireId(params: Promise<Record<string, string>> | undefined): Promise<string> {
  const resolved = await params;
  const id = resolved?.id;
  if (!id) {
    throw new Error("Missing agent id.");
  }
  return id;
}

export const GET = route(async ({ workspace, params }) => {
  const id = await requireId(params);
  const agent = await getAgent(workspace.workspaceId, id);
  if (!agent) {
    return fail({ message: "Agent not found." } as never, 404);
  }
  return ok({
    agent: { ...agent, taskModels: await listAgentTaskModels(agent.id) },
  });
});

export const PATCH = route(async ({ request, workspace, params }) => {
  const id = await requireId(params);
  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return fail({ message: "Invalid patch input." } as never, 400);
  }

  const agent = await getAgent(workspace.workspaceId, id);
  if (!agent) {
    return fail({ message: "Agent not found." } as never, 404);
  }

  const updated = await updateAgent(workspace.workspaceId, id, {
    name: parsed.data.name,
    instructions: parsed.data.instructions,
    status: parsed.data.status,
  });

  return ok({ agent: { ...updated, taskModels: await listAgentTaskModels(updated.id) } });
});

export const DELETE = route(async ({ workspace, params }) => {
  const id = await requireId(params);
  const agent = await getAgent(workspace.workspaceId, id);
  if (!agent) {
    return fail({ message: "Agent not found." } as never, 404);
  }

  // Archive rather than delete: execution history must be preserved.
  await updateAgent(workspace.workspaceId, id, { status: "ARCHIVED" });
  return ok({ agent: { id, status: "ARCHIVED" } });
});
