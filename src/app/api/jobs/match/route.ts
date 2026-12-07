// ---------------------------------------------------------------------------
// POST /api/jobs/match
// ---------------------------------------------------------------------------
// Scores jobs against the workspace's active Master CV.
//
// The request does only cheap, bounded work: it loads the Master CV through the
// ONE shared loader (`loadMatchProfile`), queries ONLY the jobs that will be
// matched, records a durable `SearchRun`, and hands the scoring + (batched)
// writes to the existing background job pattern. The client follows progress
// via GET /api/search/runs/[id]. This keeps matching off the request path and
// avoids the previous N+1 write loop.
//
// A missing Master CV is a clear 400 here — the route never returns an
// empty-profile match.
import { z } from "zod";
import { after } from "next/server";

import { route, ok, fail } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";
import { toDbError } from "@/lib/db/errors";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/db/prisma";
import { getJobListing, listJobListings } from "@/lib/db/repositories/job-listing";
import { loadMatchProfile } from "@/lib/matching/profile";
import { executeMatchRun, MATCH_BATCH_LIMIT } from "@/server/matcher";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const matchSchema = z.object({
  jobId: z.string().min(1).max(64).optional(),
  profileId: z.string().min(1).max(64).optional(),
});

export const POST = route(async ({ request, workspace }) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(appErrors.validation("Invalid JSON body."), 400);
  }

  const parsed = matchSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return fail(appErrors.validation("Invalid match request."), 400);
  }

  // 1. Load the active Master CV through the ONE shared loader. A missing CV is
  //    a clear, synchronous error, never an empty-profile match.
  const profileResult = await loadMatchProfile(workspace.workspaceId);
  if (!profileResult.ok) {
    if (profileResult.missing) {
      return fail(appErrors.validation(profileResult.message), 400);
    }
    return fail(profileResult.error, profileResult.error.status);
  }

  // `profileId` names a saved search profile (SearchRun.profileId). It comes
  // from the request, so it must belong to this workspace: otherwise the run
  // would link (and GET /api/search/runs/[id] would return) another
  // workspace's profile.
  let searchProfileId: string | null = null;
  if (parsed.data.profileId) {
    const profile = await prisma.jobSearchProfile.findFirst({
      where: { id: parsed.data.profileId, workspaceId: workspace.workspaceId },
      select: { id: true },
    });
    if (!profile) return fail(appErrors.notFound("Search profile not found."), 404);
    searchProfileId = profile.id;
  }

  // 2. Query ONLY the jobs that will be matched (no fetch-all then filter).
  const jobIds: string[] = [];
  if (parsed.data.jobId) {
    const job = await getJobListing(workspace.workspaceId, parsed.data.jobId);
    if (!job.ok) return fail(toDbError(job.error), job.error.status);
    if (!job.data) return fail(appErrors.notFound("Job not found."), 404);
    jobIds.push(job.data.id);
  } else {
    const list = await listJobListings({
      workspaceId: workspace.workspaceId,
      limit: MATCH_BATCH_LIMIT,
    });
    if (!list.ok) return fail(toDbError(list.error), list.error.status);
    jobIds.push(...list.data.listings.map((listing) => listing.id));
  }

  // 3. Persist a durable run (QUEUED) and hand the scoring to the background
  //    pattern. The response returns immediately; `after` drives the runner to
  //    completion after the response so Vercel keeps the function alive.
  const run = await prisma.searchRun.create({
    data: {
      workspaceId: workspace.workspaceId,
      profileId: searchProfileId,
      trigger: "match",
      status: "QUEUED",
      totalItems: jobIds.length,
    },
    select: { id: true },
  });

  after(() =>
    executeMatchRun({
      workspaceId: workspace.workspaceId,
      runId: run.id,
      // The runner's `profileId` is the Master CV a score was computed from
      // (MatchAnalysis.profileId), not a search profile: let it use the CV it
      // loads itself.
      profileId: null,
      jobIds,
    }).catch((error) => {
      logger.error("match.run_background_failed", { runId: run.id, error: String(error) });
    })
  );

  return ok({ runId: run.id, status: "QUEUED", jobCount: jobIds.length }, { status: 202 });
});