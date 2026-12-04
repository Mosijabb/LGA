import { z } from "zod";

import { route, ok, fail } from "@/lib/api/handlers";
import { toDbError } from "@/lib/db/errors";
import { listJobListings } from "@/lib/db/repositories/job-listing";
import { getMasterCvContent } from "@/lib/db/repositories/profile";
import { upsertMatchAnalysis } from "@/lib/db/repositories/match-analysis";
import { scoreMatch } from "@/lib/matching/engine";
import { masterCvToProfile, jobListingToInput } from "@/lib/matching/mappers";


const matchSchema = z.object({
  jobId: z.string().optional(),
  profileId: z.string().optional(),
});

export const runtime = "nodejs";

export const POST = route(async ({ request, workspace }) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail({ message: "Invalid JSON body." } as never, 400);
  }

  const parsed = matchSchema.safeParse(body);
  if (!parsed.success) {
    return fail({ message: "Invalid match request." } as never, 400);
  }

  // Retrieve the Master CV and use the existing mapper to build the profile.
  const masterResult = await getMasterCvContent(workspace.workspaceId);
  if (!masterResult.ok) return fail({ message: masterResult.error.message }, 400);
  if (!masterResult.data) return fail({ message: "No master CV found for this workspace." }, 400);

  // Use the existing masterCvToProfile mapper which handles all the type
  // conversions and fallbacks correctly.
  const profile = masterCvToProfile(masterResult.data.masterCv, undefined);

  let listings;
  if (parsed.data.jobId) {
    const result = await listJobListings({
      workspaceId: workspace.workspaceId,
      limit: 1,
      offset: 0,
    });
    if (!result.ok) return fail(toDbError(result.error), result.error.status);
    listings = result.data.listings.filter((l) => l.id === parsed.data!.jobId);
  } else {
    const result = await listJobListings({
      workspaceId: workspace.workspaceId,
      limit: 50,
      offset: 0,
    });
    if (!result.ok) return fail(toDbError(result.error), result.error.status);
    listings = result.data.listings;
  }

  const matches = [];
  for (const listing of listings) {
    const jobInput = jobListingToInput(listing);
    const result = scoreMatch(profile, jobInput);

    await upsertMatchAnalysis({
      workspaceId: workspace.workspaceId,
      jobId: listing.id,
      profileId: parsed.data.profileId ?? null,
      score: result.score,
      band: result.band,
      breakdownJson: result.breakdown,
      evidenceJson: {},
      matchedJson: { matched: result.matched },
      missingJson: { missing: result.missing },
      concernsJson: { concerns: result.concerns },
      reasonsJson: { reasons: result.reasons },
      weightsJson: result.weights,
      semanticDelta: result.semanticDelta ?? null,
    });

    matches.push({
      jobId: listing.id,
      score: result.score,
      band: result.band,
      reasons: result.reasons,
      matched: result.matched,
      missing: result.missing,
    });
  }

  return ok({ matches });
});