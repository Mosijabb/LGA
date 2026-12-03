import { route, ok, fail } from "@/lib/api/handlers";
import { getExecution, stopAgentExecution } from "@/lib/agent/runtime";

export const dynamic = "force-dynamic";

async function requireId(params: Promise<Record<string, string>> | undefined): Promise<string> {
  const resolved = await params;
  const id = resolved?.id;
  if (!id) {
    throw new Error("Missing execution id.");
  }
  return id;
}

export const GET = route(async ({ workspace, params }) => {
  const id = await requireId(params);
  const result = await getExecution(workspace.workspaceId, id);
  if (!result) {
    return fail({ message: "Execution not found." } as never, 404);
  }
  return ok(result);
});

export const POST = route(async ({ request, workspace, params }) => {
  const id = await requireId(params);
  const body = await request.json().catch(() => null);
  const action = body && typeof body === "object" && "action" in body ? (body as { action: string }).action : null;

  if (action === "stop") {
    await stopAgentExecution(workspace.workspaceId, id);
    return ok({ executionId: id, status: "CANCELLED" });
  }

  return fail({ message: "Unknown action." } as never, 400);
});
