import { z } from "zod";

import { prisma } from "@/lib/db/prisma";
import { ok, fail, route } from "@/lib/api/handlers";
import { JobListingStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  status: z.nativeEnum(JobListingStatus).optional(),
});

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

export const PATCH = route(async ({ request, workspace }) => {
  const id = new URL(request.url).pathname.split("/").filter(Boolean).pop();
  if (!id) return fail(new Error("Job id required"), 400);

  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return fail(new Error("Invalid request body"), 400);
  }

  const job = await prisma.jobListing.update({
    where: { id, workspaceId: workspace.workspaceId },
    data: {
      ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
    },
    include: {
      matches: { orderBy: { score: "desc" }, take: 1 },
      applications: { take: 1 },
      source: { select: { id: true, kind: true, name: true } },
    },
  });

  return ok({ job });
});