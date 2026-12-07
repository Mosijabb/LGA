/**
 * Background orchestration for a match run: load Master CV -> score -> batched
 * persist -> record status on the durable SearchRun row.
 *
 * This reuses the EXISTING background-job pattern (a `SearchRun` row created by
 * the route + a fire-and-forget runner) exactly like `executeDiscoveryRun`. The
 * HTTP route returns as soon as the run is queued; the actual scoring and the
 * batched writes happen here, off the request path.
 *
 * Matching is deterministic (no AI), so a run works without an API key.
 */
import "server-only";

import { prisma } from "@/lib/db/prisma";
import { logger } from "@/lib/logger";
import { DEFAULT_WEIGHTS, scoreMatch } from "@/lib/matching/engine";
import { jobListingToInput } from "@/lib/matching/mappers";
import { loadMatchProfile } from "@/lib/matching/profile";
import { applySalaryPreferences, withPreferenceConcerns } from "@/lib/matching/preferences";
import { loadSearchPreferences } from "@/lib/db/repositories/workspace-settings";
import { listJobListings, listJobListingsByIds } from "@/lib/db/repositories/job-listing";
import {
  bulkUpsertMatchAnalyses,
  type CreateMatchAnalysisInput,
} from "@/lib/db/repositories/match-analysis";
import type { JobListing } from "@prisma/client";

/** How many of the most recent jobs a batch match scores when no ids are given. */
export const MATCH_BATCH_LIMIT = 50;

export interface ExecuteMatchRunInput {
  workspaceId: string;
  runId: string;
  profileId?: string | null;
  /** Explicit job ids to match. When omitted, the most recent jobs are used. */
  jobIds?: string[];
}

export interface MatchRunSummary {
  matched: number;
  jobCount: number;
}

/**
 * Execute a queued match run. Never throws for expected failures (a missing
 * Master CV, an empty workspace): the failure is recorded on the run row so the
 * UI can show it. Unexpected errors mark the run FAILED and are re-thrown.
 */
export async function executeMatchRun(input: ExecuteMatchRunInput): Promise<MatchRunSummary> {
  await prisma.searchRun.update({
    where: { id: input.runId },
    data: { status: "RUNNING", startedAt: new Date() },
  });

  try {
    // Load the Master CV through the ONE shared loader. A missing CV is a clear
    // configuration failure, never a silent empty match.
    const profileResult = await loadMatchProfile(input.workspaceId);
    if (!profileResult.ok) {
      await prisma.searchRun.update({
        where: { id: input.runId },
        data: {
          status: "FAILED",
          failureKind: profileResult.missing ? "CONFIGURATION" : "UNKNOWN",
          errorSummary: profileResult.missing
            ? profileResult.message
            : "Could not load the Master CV for matching.",
          finishedAt: new Date(),
        },
      });
      return { matched: 0, jobCount: 0 };
    }

    // Query ONLY the jobs that will be matched.
    const jobs = await loadTargetJobs(input);
    // Job Preferences: the saved salary range is scored and exclusions become concerns.
    const preferences = await loadSearchPreferences(input.workspaceId);
    const { masterCv } = profileResult;
    const profile = applySalaryPreferences(profileResult.profile, preferences);

    // Score (pure, deterministic) and build one write payload per job. No
    // database round trip happens inside this loop.
    const payloads: CreateMatchAnalysisInput[] = jobs.map((job) => {
      const jobInput = jobListingToInput(job, {
        description: readDescription(job.rawPayload),
        requirements: readStringArray(job.rawPayload, "requirements"),
        responsibilities: readStringArray(job.rawPayload, "responsibilities"),
      });
      const result = withPreferenceConcerns(scoreMatch(profile, jobInput, DEFAULT_WEIGHTS), jobInput, preferences);
      return {
        workspaceId: input.workspaceId,
        jobId: job.id,
        profileId: input.profileId ?? masterCv.id,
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
      };
    });

    // Batched writes: chunked transactions instead of one round trip per job.
    const write = await bulkUpsertMatchAnalyses(payloads);
    if (!write.ok) throw write.error;

    await prisma.searchRun.update({
      where: { id: input.runId },
      data: {
        status: "SUCCEEDED",
        matched: write.data.written,
        processedItems: write.data.written,
        totalItems: jobs.length,
        finishedAt: new Date(),
      },
    });

    logger.info("match.run_finished", {
      runId: input.runId,
      jobCount: jobs.length,
      written: write.data.written,
    });
    return { matched: write.data.written, jobCount: jobs.length };
  } catch (error) {
    logger.error("match.run_failed", { runId: input.runId, error: String(error) });
    await prisma.searchRun.update({
      where: { id: input.runId },
      data: {
        status: "FAILED",
        failureKind: "UNKNOWN",
        errorSummary: "The match run failed. See agent logs for details.",
        finishedAt: new Date(),
      },
    });
    throw error;
  }
}

/** Load exactly the target jobs: the given ids, or the most recent listings. */
async function loadTargetJobs(input: ExecuteMatchRunInput): Promise<JobListing[]> {
  if (input.jobIds?.length) {
    const result = await listJobListingsByIds(input.workspaceId, input.jobIds);
    if (!result.ok) throw result.error;
    return result.data;
  }
  const result = await listJobListings({
    workspaceId: input.workspaceId,
    limit: MATCH_BATCH_LIMIT,
  });
  if (!result.ok) throw result.error;
  return result.data.listings;
}

function readDescription(raw: unknown): string {
  const record = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return typeof record.description === "string" ? record.description : "";
}

function readStringArray(raw: unknown, key: string): string[] {
  const record = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const value = record[key];
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}
