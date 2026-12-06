import { z } from "zod";
import { after } from "next/server";

import { prisma } from "@/lib/db/prisma";
import { ok, route } from "@/lib/api/handlers";
import { executeDiscoveryRun } from "@/server/runner";

export const dynamic = "force-dynamic";

const runSchema = z.object({
  profileId: z.string().optional(),
  sourceIds: z.array(z.string()).optional(),
  /** Ad-hoc search terms for this run only (not persisted to a profile). */
  query: z.string().max(500).optional(),
  keywords: z.array(z.string()).max(50).optional(),
  locations: z.array(z.string()).max(50).optional(),
  remote: z.enum(["REMOTE", "HYBRID", "ON_SITE", "ANY"]).optional(),
  employmentTypes: z.array(z.string()).max(20).optional(),
  /** Persist these ad-hoc terms as a reusable named search profile. */
  saveAs: z.string().min(1).max(120).optional(),
});

/**
 * POST /api/search/run — start a discovery + matching run.
 *
 * The run is created (QUEUED) and the work is started in the background; the
 * client polls /api/search/runs/[id] for progress. On Vercel, drive the run to
 * completion from a queue/worker or a long-running route; locally the promise
 * continues. Matching is deterministic and does not require an AI key.
 *
 * Ad-hoc `query`/`keywords` let the user search without first creating a named
 * profile. When `saveAs` is supplied, the terms are persisted as a
 * `JobSearchProfile` so they can be reused.
 */
export const POST = route(async ({ request, workspace }) => {
  const body = await request.json().catch(() => null);
  const parsed = runSchema.safeParse(body ?? {});
  const data = parsed.success ? parsed.data : {};

  const allSources = await prisma.integrationConnection.findMany({
    where: { workspaceId: workspace.workspaceId, enabled: true },
  });
  const sourceIds = data.sourceIds?.length ? data.sourceIds : undefined;
  const sources = sourceIds ? allSources.filter((s) => sourceIds.includes(s.id)) : allSources;

  // Resolve the profile: an explicit one, a newly saved ad-hoc one, or null.
  let profileId = data.profileId ?? null;
  if (!profileId && data.saveAs && (data.query || data.keywords?.length)) {
    const created = await prisma.jobSearchProfile.create({
      data: {
        workspaceId: workspace.workspaceId,
        name: data.saveAs,
        query: data.query ?? null,
        keywords: data.keywords ?? [],
        locations: data.locations ?? [],
        remote: data.remote ?? "ANY",
        employmentTypes: (data.employmentTypes ?? []) as never[],
        sourceIds: sourceIds ?? [],
      },
      select: { id: true },
    });
    profileId = created.id;
  }

  const profile = profileId
    ? await prisma.jobSearchProfile.findFirst({ where: { id: profileId, workspaceId: workspace.workspaceId } })
    : null;

  const run = await prisma.searchRun.create({
    data: {
      workspaceId: workspace.workspaceId,
      profileId,
      trigger: profile ? "profile" : "manual",
      status: "QUEUED",
      totalItems: sources.length,
    },
  });

  // The run is durable: the HTTP response only reports the QUEUED id. Drive the
  // run to completion after the response so Vercel keeps the function alive
  // instead of terminating it (next/server's `after`).
  after(() =>
    executeDiscoveryRun({
      workspaceId: workspace.workspaceId,
      runId: run.id,
      profileId,
      // Ad-hoc terms override the profile for this run only.
      adHoc: {
        query: data.query ?? null,
        keywords: data.keywords ?? [],
        locations: data.locations ?? [],
        remote: data.remote ?? null,
        employmentTypes: data.employmentTypes ?? [],
      },
    }).catch((error) => {
      console.error("[search.run] background failure", error);
    })
  );

  return ok({ runId: run.id, status: "QUEUED", sourceCount: sources.length, profileId });
});