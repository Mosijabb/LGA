import { prisma } from "@/lib/db/prisma";
import { ok, fail, route } from "@/lib/api/handlers";

export const dynamic = "force-dynamic";

export const GET = route(async ({ request, workspace }) => {
  const id = new URL(request.url).pathname.split("/").filter(Boolean).pop();
  if (!id) return fail(new Error("Run id required"), 400);
  const run = await prisma.searchRun.findFirst({
    where: { id, workspaceId: workspace.workspaceId },
    include: { profile: true, items: { orderBy: { createdAt: "asc" } } },
  });
  if (!run) return fail(new Error("Run not found"), 404);
  return ok({ run });
});