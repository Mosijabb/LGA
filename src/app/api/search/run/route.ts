import { z } from "zod";

import { prisma } from "@/lib/db/prisma";
import { ok, route } from "@/lib/api/handlers";
import { executeDiscoveryRun } from "@/server/runner";

export const dynamic = "force-dynamic";

const runSchema = z.object({
  profileId: z.string().optional(),
  sourceIds: z.array(z.string()).optional(),
});

/**
 * POST /api/search/run — start a discovery + matching run.
 *
 * The run is created (QUEUED) and the work is started in the background; the
 * client polls /api/search/runs/[id] for progress. On Vercel, drive the run to
 * completion from a queue/worker or a long-running route; locally the promise
 * continues. Matching is deterministic and does not require an AI key.
 */
export const POST = route(async ({ request, workspace }) => {
  const body = await request.json().catch(() => null);
  const parsed = runSchema.safeParse(body ?? {});
  const profileId = parsed.success ? parsed.data.profileId ?? null : null;

  const profile = profileId
    ? await prisma.jobSearchProfile.findFirst({ where: { id: profileId, workspaceId: workspace.workspaceId } })
    : null;

  const allSources = await prisma.integrationConnection.findMany({
    where: { workspaceId: workspace.workspaceId, enabled: true },
  });
  const sourceIds = parsed.success && parsed.data.sourceIds?.length ? parsed.data.sourceIds : undefined;
  const sources = sourceIds ? allSources.filter((s) => sourceIds.includes(s.id)) : allSources;

  const run = await prisma.searchRun.create({
    data: {
      workspaceId: workspace.workspaceId,
      profileId,
      trigger: profile ? "profile" : "manual",
      status: "QUEUED",
      totalItems: sources.length,
    },
  });

  void executeDiscoveryRun({
    workspaceId: workspace.workspaceId,
    runId: run.id,
    profileId,
    sourceIds,
  }).catch((error) => {
    console.error("[search.run] background failure", error);
  });

  return ok({ runId: run.id, status: "QUEUED", sourceCount: sources.length });
});