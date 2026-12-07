import { route, ok, fail } from "@/lib/api/handlers";
import { parseIdParam } from "@/lib/api/params";
import { appErrors } from "@/lib/errors/app-error";
import { getExecution, stopAgentExecution } from "@/lib/agent/runtime";

export const dynamic = "force-dynamic";

export const GET = route(async ({ workspace, params }) => {
  const id = await parseIdParam(params);
  const result = await getExecution(workspace.workspaceId, id);
  if (!result) {
    return fail(appErrors.notFound("Execution not found."), 404);
  }
  return ok(result);
});

export const POST = route(async ({ request, workspace, params }) => {
  const id = await parseIdParam(params);
  const body = await request.json().catch(() => null);
  const action = body && typeof body === "object" && "action" in body ? (body as { action: string }).action : null;

  if (action === "stop") {
    await stopAgentExecution(workspace.workspaceId, id);
    return ok({ executionId: id, status: "CANCELLED" });
  }

  return fail(appErrors.validation("Unknown action."), 400);
});
