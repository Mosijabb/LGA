import { prisma } from "@/lib/db/prisma";
import { ok, fail, route } from "@/lib/api/handlers";

export const dynamic = "force-dynamic";

export const GET = route(async ({ request, workspace }) => {
  const id = new URL(request.url).pathname.split("/").filter(Boolean).pop();
  if (!id) return fail(new Error("Job id required"), 400);
  const job = await prisma.jobListing.findFirst({
    where: { id, workspaceId: workspace.workspaceId },
    include: {
      matches: { orderBy: { score: "desc" }, take: 1 },
      applications: { take: 1 },
      source: { select: { id: true, kind: true, name: true } },
    },
  });
  if (!job) return fail(new Error("Job not found"), 404);
  return ok({ job });
});