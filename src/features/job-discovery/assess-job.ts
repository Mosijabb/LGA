// ---------------------------------------------------------------------------
// Job-fit assessment
// ---------------------------------------------------------------------------
// Scores one discovered job against the workspace's Master CV using the
// deterministic matching engine (0-100, weighted, explainable). The result is
// persisted as a MatchAnalysis row that stores the matched, missing and concern
// lists, so the UI can always show the reasoning behind a score.
//
// If there is no Master CV, no score is produced: the function refuses rather than
// guessing a number.
import "server-only";

import { prisma } from "@/lib/db/prisma";
import { appErrors } from "@/lib/errors/app-error";
import { masterCvToProfile, jobListingToInput } from "@/lib/matching/mappers";
import { scoreMatch, DEFAULT_WEIGHTS } from "@/lib/matching/engine";
import { getMasterCv, saveMatchAnalysis } from "@/lib/db/repositories/profile";
import { loadSearchPreferences } from "@/lib/db/repositories/workspace-settings";
import {
  applySalaryPreferences,
  withPreferenceConcerns,
  type SearchPreferences,
} from "@/lib/matching/preferences";

export interface AssessmentResult {
  jobId: string;
  score: number;
  band: string;
  matched: string[];
  missing: string[];
  concerns: string[];
  reasons: string[];
  breakdown: Record<string, number>;
  assessedAt: Date;
}

/**
 * Assess one job. Persists the result (upsert) and returns the explanation.
 * Job Preferences apply: the saved salary range is scored, and an excluded
 * company or title keyword is reported as a concern. `preferences` can be passed
 * by a caller that assesses many jobs, so they are loaded once.
 */
export async function assessJobFit(input: {
  workspaceId: string;
  jobId: string;
  preferences?: SearchPreferences;
}): Promise<AssessmentResult> {
  const job = await prisma.jobListing.findFirst({
    where: { id: input.jobId, workspaceId: input.workspaceId },
  });
  if (!job) throw appErrors.notFound("Job not found.");

  const masterResult = await getMasterCv(input.workspaceId);
  if (!masterResult.ok) throw masterResult.error;
  const masterCv = masterResult.data;
  if (!masterCv) {
    throw appErrors.validation("Create your Master CV before assessing job fit.");
  }

  const preferences = input.preferences ?? (await loadSearchPreferences(input.workspaceId));
  const profile = applySalaryPreferences(masterCvToProfile(masterCv, null), preferences);
  const jobInput = jobListingToInput(job, {
    description: readDescription(job.rawPayload),
    requirements: readStringArray(job.rawPayload, "requirements"),
    responsibilities: readStringArray(job.rawPayload, "responsibilities"),
  });
  const result = withPreferenceConcerns(scoreMatch(profile, jobInput, DEFAULT_WEIGHTS), jobInput, preferences);

  const saved = await saveMatchAnalysis({
    workspaceId: input.workspaceId,
    jobId: job.id,
    profileId: masterCv.id,
    result: {
      score: result.score,
      band: result.band,
      breakdown: result.breakdown,
      reasons: result.reasons,
      matched: result.matched,
      missing: result.missing,
      concerns: result.concerns,
      dimensions: result.dimensions,
      weights: result.weights,
    },
  });

  // Record the assessment in the application pipeline. Only a job with no
  // application yet (or one still at DISCOVERED) is advanced; a job that is
  // further along (READY_TO_APPLY, APPLIED, ...) keeps its stage.
  await markApplicationAssessed(input.workspaceId, job.id, result.score);

  return {
    jobId: job.id,
    score: result.score,
    band: result.band,
    matched: result.matched,
    missing: result.missing,
    concerns: result.concerns,
    reasons: result.reasons,
    breakdown: result.breakdown,
    assessedAt: saved.computedAt,
  };
}

/**
 * Move a job's application to ASSESSED when it is still at DISCOVERED, appending an
 * application event. Applications already past DISCOVERED are left untouched.
 */
async function markApplicationAssessed(workspaceId: string, jobId: string, score: number): Promise<void> {
  const existing = await prisma.application.findFirst({ where: { workspaceId, jobId } });
  if (existing) {
    if (existing.status !== "DISCOVERED") return;
    await prisma.$transaction([
      prisma.application.update({
        where: { id: existing.id },
        data: { status: "ASSESSED", lastActivityAt: new Date() },
      }),
      prisma.applicationEvent.create({
        data: {
          workspaceId,
          applicationId: existing.id,
          fromStatus: "DISCOVERED",
          toStatus: "ASSESSED",
          note: `Assessed with fit score ${score}`,
        },
      }),
    ]);
    return;
  }
  await prisma.$transaction(async (tx) => {
    const created = await tx.application.create({
      data: { workspaceId, jobId, status: "ASSESSED", lastActivityAt: new Date() },
    });
    await tx.applicationEvent.create({
      data: {
        workspaceId,
        applicationId: created.id,
        fromStatus: null,
        toStatus: "ASSESSED",
        note: `Assessed with fit score ${score}`,
      },
    });
  });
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

