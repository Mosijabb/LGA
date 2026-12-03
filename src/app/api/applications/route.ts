import { z } from "zod";

import { prisma } from "@/lib/db/prisma";
import { ok, fail, route, readJson } from "@/lib/api/handlers";
import { createApplication, updateApplicationStatus, listApplications } from "@/lib/db/repositories/applications";
import { ApplicationStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  jobId: z.string().min(1),
  note: z.string().max(4000).optional(),
  status: z.nativeEnum(ApplicationStatus).optional(),
});

export const GET = route(async ({ request, workspace }) => {
  const { searchParams } = new URL(request.url);
  const statusParam = searchParams.get("status");
  const status = statusParam ? (statusParam as ApplicationStatus) : undefined;
  const applications = await listApplications(workspace.workspaceId, {
    status,
    search: searchParams.get("q") ?? undefined,
  });
  return ok({ applications });
});

export const POST = route(async ({ request, workspace }) => {
  const body = await readJson(request, createSchema);
  if (!body) return fail(new Error("Invalid body"), 400);
  const job = await prisma.jobListing.findFirst({ where: { id: body.jobId, workspaceId: workspace.workspaceId } });
  if (!job) return fail(new Error("Job not found"), 404);

  const application = await createApplication({
    workspaceId: workspace.workspaceId,
    jobId: body.jobId,
    status: body.status,
    note: body.note,
    actorUserId: workspace.user.id,
  });
  return ok({ application }, { status: 201 });
});

const updateSchema = z.object({
  applicationId: z.string().min(1),
  status: z.nativeEnum(ApplicationStatus),
  note: z.string().max(4000).optional(),
});

export const PATCH = route(async ({ request, workspace }) => {
  const body = await readJson(request, updateSchema);
  if (!body) return fail(new Error("Invalid body"), 400);
  const application = await updateApplicationStatus({
    workspaceId: workspace.workspaceId,
    applicationId: body.applicationId,
    toStatus: body.status,
    note: body.note,
    actorUserId: workspace.user.id,
  });
  return ok({ application });
});