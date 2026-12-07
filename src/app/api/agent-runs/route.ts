import { z } from "zod";

import { route, ok, fail } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";
import { queueAgentTask, listExecutions, type StartAgentTaskInput } from "@/lib/agent/runtime";
import type { TaskName } from "@/lib/model-router/resolve";

export const dynamic = "force-dynamic";

const startSchema = z.object({
  agentId: z.string().optional(),
  task: z.string(),
  runtimeOverride: z
    .object({
      providerAccountId: z.string().optional().nullable(),
      modelId: z.string().optional().nullable(),
      fallbacks: z.array(z.string()).optional(),
    })
    .optional(),
});

export const GET = route(async ({ workspace }) => {
  const executions = await listExecutions(workspace.workspaceId);
  return ok({ executions });
});

export const POST = route(async ({ request, workspace }) => {
  const body = await request.json().catch(() => null);
  const parsed = startSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return fail(appErrors.validation("Invalid start request."), 400);
  }

  const input: StartAgentTaskInput = {
    workspaceId: workspace.workspaceId,
    agentId: parsed.data.agentId ?? null,
    task: parsed.data.task as TaskName,
    messages: [{ role: "user", content: `Run the ${parsed.data.task} task.` }],
    responseSchema: {
      name: "agent_result",
      description: "Result of the agent task.",
      schema: {
        type: "object",
        properties: {
          summary: { type: "string" },
          result: { type: "string" },
        },
        required: ["summary", "result"],
        additionalProperties: false,
      },
    },
    runtimeOverride: parsed.data.runtimeOverride,
  };

  const executionId = await queueAgentTask(input);
  return ok({ executionId, status: "QUEUED" }, { status: 202 });
});
