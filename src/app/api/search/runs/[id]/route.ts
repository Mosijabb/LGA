import { prisma } from "@/lib/db/prisma";
import { ok, fail, route } from "@/lib/api/handlers";
import { parseIdParam } from "@/lib/api/params";
import { appErrors } from "@/lib/errors/app-error";

export const dynamic = "force-dynamic";

export const GET = route(async ({ workspace, params }) => {
  const id = await parseIdParam(params, "A valid run id is required.");
  const run = await prisma.searchRun.findFirst({
    where: { id, workspaceId: workspace.workspaceId },
    include: { profile: true, items: { orderBy: { createdAt: "asc" } } },
  });
  if (!run) return fail(appErrors.notFound("Run not found."), 404);
  return ok({ run });
});
