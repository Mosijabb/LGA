import { z } from "zod";

import { route, ok, fail } from "@/lib/api/handlers";
import { toDbError } from "@/lib/db/errors";
import {
  listJobListings,
} from "@/lib/db/repositories/job-listing";
import { upsertMatchAnalysis } from "@/lib/db/repositories/match-analysis";
import { scoreMatch } from "@/lib/matching/engine";
import { normalizeEmploymentType } from "@/lib/matching/mappers";
import type { CandidateProfileInput, JobInput } from "@/lib/matching/types";

const matchSchema = z.object({
  jobId: z.string().optional(),
  profileId: z.string().optional(),
});

export const runtime = "nodejs";

/**
 * Convert a JobListing from the DB into a JobInput for the matching engine.
 */
interface ListingForMatch {
  title: string;
  company: string;
  location: string | null;
  isRemote: boolean | null;
  employmentType: string | null;
  salaryMin: { toString(): string } | null;
  salaryMax: { toString(): string } | null;
  currency: string | null;
  rawPayload: unknown;
}

function listingToJobInput(listing: ListingForMatch): JobInput {
  const payload = (listing.rawPayload ?? {}) as Record<string, unknown>;
  const list = (value: unknown): string[] => (Array.isArray(value) ? (value as string[]) : []);
  return {
    title: listing.title,
    company: listing.company,
    description: typeof payload.description === "string" ? payload.description : "",
    requirements: list(payload.requirements),
    responsibilities: list(payload.responsibilities),
    skills: list(payload.skills),
    location: listing.location ?? null,
    country: null,
    isRemote: listing.isRemote ?? null,
    remoteType: listing.isRemote ? "remote" : "unknown",
    employmentType: normalizeEmploymentType(listing.employmentType),
    seniority: null,
    industry: null,
    salaryMin: listing.salaryMin ? Number(listing.salaryMin.toString()) : null,
    salaryMax: listing.salaryMax ? Number(listing.salaryMax.toString()) : null,
    currency: listing.currency ?? null,
    salaryPeriod: null,
    visaSponsorship: null,
    publishedDaysAgo: null,
    keywords: [],
  };
}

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

  // For now, build a minimal candidate profile from the request context
  // In a full implementation this would come from the user's master CV
  const profile: CandidateProfileInput = {
    skills: [],
    jobTitles: [],
    yearsExperience: null,
    degreeLevel: null,
    fieldsOfStudy: [],
    researchTopics: [],
    seniority: "unknown",
    preferredLocations: [],
    preferredCountries: [],
    remotePreference: "any",
    desiredSalaryMin: null,
    desiredSalaryMax: null,
    currency: null,
    employmentTypes: [],
    minYearsExperience: null,
  };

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
    const jobInput = listingToJobInput(listing);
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
      concerns: result.concerns,
    });
  }

  return ok({ matches });
});