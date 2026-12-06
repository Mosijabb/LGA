import { z } from "zod";

import { prisma } from "@/lib/db/prisma";
import { ok, fail, route } from "@/lib/api/handlers";
import { JobListingStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

async function requireId(params: Promise<Record<string, string>> | Promise<{ id: string }> | undefined): Promise<string> {
  const resolved = await params;
  const id = resolved?.id;
  if (!id) throw new Error("Missing job id");
  return id;
}

const patchSchema = z.object({
  status: z.nativeEnum(JobListingStatus).optional(),
});

export const GET = route(async ({ request: _request, workspace, params }) => {
  const id = await requireId(params);
  const job = await prisma.jobListing.findFirst({
    where: { id, workspaceId: workspace.workspaceId },
    include: {
      matches: { orderBy: { computedAt: "desc" }, take: 1 },
      applications: { select: { id: true, status: true }, take: 1 },
      source: { select: { id: true, kind: true, name: true } },
      sourceRefs: { select: { source: { select: { id: true, kind: true, name: true } } } },
    },
  });

  if (!job) return fail(new Error("Job not found"), 404);

  const match = job.matches[0];
  const application = job.applications[0];

  return ok({
    job: {
      id: job.id,
      title: job.title,
      company: job.company,
      location: job.location,
      employmentType: job.employmentType,
      salaryRaw: job.salaryRaw,
      salaryMin: job.salaryMin?.toString() ?? null,
      salaryMax: job.salaryMax?.toString() ?? null,
      currency: job.currency,
      isRemote: job.isRemote,
      status: job.status,
      firstSeenAt: job.firstSeenAt.toISOString(),
      lastSeenAt: job.lastSeenAt.toISOString(),
      sourceUrl: job.sourceUrl,
      source: job.source ? { id: job.source.id, kind: job.source.kind, name: job.source.name } : null,
      sources: job.sourceRefs.map((sr) => ({ id: sr.source.id, kind: sr.source.kind, name: sr.source.name })),
      score: match?.score ?? null,
      band: match?.band ?? null,
      matchBreakdown: match?.breakdownJson ?? null,
      matchEvidence: match?.evidenceJson ?? null,
      matchMatched: match?.matchedJson ?? null,
      matchMissing: match?.missingJson ?? null,
      matchConcerns: match?.concernsJson ?? null,
      matchReasons: match?.reasonsJson ?? null,
      matchWeights: match?.weightsJson ?? null,
      semanticDelta: match?.semanticDelta ?? null,
      semanticJson: match?.semanticJson ?? null,
      scoringConfigVersion: match?.scoringConfigVersion ?? null,
      applicationId: application?.id ?? null,
      applicationStatus: application?.status ?? null,
    },
  });
});

export const PATCH = route(async ({ request, workspace, params }) => {
  const id = await requireId(params);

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
      matches: { orderBy: { computedAt: "desc" }, take: 1 },
      applications: { take: 1 },
      source: { select: { id: true, kind: true, name: true } },
    },
  });

  return ok({ job });
});