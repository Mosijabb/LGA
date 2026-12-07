import "server-only";

import { prisma } from "@/lib/db/prisma";
import { appErrors } from "@/lib/errors/app-error";
import { getMasterCvContent, saveMatchAnalysis } from "@/lib/db/repositories/profile";
import { jobListingToInput, masterCvToProfile } from "@/lib/matching/mappers";
import { scoreMatch, applySemanticDelta, DEFAULT_WEIGHTS } from "@/lib/matching/engine";
import type { MatchResult } from "@/lib/matching/types";
import { compareJobToMasterCv } from "@/features/job-intelligence/runner";

/**
 * Combined assessment: deterministic fit (authoritative score) + optional
 * semantic skill check (advisory explanation, bounded delta).
 *
 * The deterministic engine always produces the base score. The semantic skill
 * produces an independent 0-100 judgement and, when it succeeds, a small
 * clamped delta that can be applied on top. When AI is disabled/unavailable the
 * assessment still succeeds on the deterministic result alone.
 */
export interface AssessmentOutcome {
  jobId: string;
  /** The score stored for the job (deterministic, or deterministic+bounded delta). */
  score: number;
  band: MatchResult["band"];
  /** The pure deterministic score before any semantic delta. */
  deterministicScore: number;
  /** The bounded delta applied from the semantic skill (0 when not used). */
  semanticDelta: number;
  matched: string[];
  missing: string[];
  concerns: string[];
  reasons: string[];
  breakdown: Record<string, number>;
  semantic: {
    score: number;
    band: string;
    matched: string[];
    missing: string[];
    concerns: string[];
    reasoning: string;
    modelId: string;
  } | null;
  /** Why the semantic skill did not contribute (null when it ran and contributed). */
  semanticSkippedReason: string | null;
  assessedAt: Date;
}

export interface AssessWithSemanticInput {
  workspaceId: string;
  jobId: string;
  /** When false, only the deterministic result is produced. */
  useSemantic?: boolean;
}
export async function assessJobWithSemantic(input: AssessWithSemanticInput): Promise<AssessmentOutcome> {
  const job = await prisma.jobListing.findFirst({
    where: { id: input.jobId, workspaceId: input.workspaceId },
  });
  if (!job) throw appErrors.notFound("Job not found.");

  const masterResult = await getMasterCvContent(input.workspaceId);
  if (!masterResult.ok) throw masterResult.error;
  if (!masterResult.data) {
    throw appErrors.validation("Create your Master CV before assessing job fit.");
  }
  const { masterCv, content } = masterResult.data;

  // Deterministic baseline.
  const profile = masterCvToProfile(masterCv, null);
  const jobInput = jobListingToInput(job, {
    description: readDescription(job.rawPayload),
    requirements: readStringArray(job.rawPayload, "requirements"),
    responsibilities: readStringArray(job.rawPayload, "responsibilities"),
  });
  const deterministic = scoreMatch(profile, jobInput, DEFAULT_WEIGHTS);

  let semanticDelta = 0;
  let semantic: AssessmentOutcome["semantic"] = null;
  let semanticSkippedReason: string | null = null;

  if (input.useSemantic !== false) {
    const comparison = await compareJobToMasterCv({
      workspaceId: input.workspaceId,
      content: content as Record<string, unknown>,
      job: toSkillJobInput(jobInput),
    });

    if (comparison.ok) {
      const { data } = comparison;
      // The delta is clamped by applySemanticDelta (default ±8) so a semantic
      // call can never overturn the deterministic score.
      const adjusted = applySemanticDelta(deterministic, data.semanticScore - deterministic.score);
      semanticDelta = adjusted.semanticDelta ?? 0;
      semantic = {
        score: data.semanticScore,
        band: data.band,
        matched: data.matched,
        missing: data.missing,
        concerns: data.concerns,
        reasoning: data.reasoning,
        modelId: comparison.modelId,
      };
      semanticSkippedReason = null;

      await saveMatchAnalysis({
        workspaceId: input.workspaceId,
        jobId: job.id,
        profileId: masterCv.id,
        result: {
          score: adjusted.score,
          band: adjusted.band,
          breakdown: adjusted.breakdown,
          reasons: adjusted.reasons,
          matched: adjusted.matched,
          missing: adjusted.missing,
          concerns: adjusted.concerns,
          dimensions: adjusted.dimensions,
          weights: adjusted.weights,
        },
        semanticDelta,
        semanticJson: {
          score: data.semanticScore,
          band: data.band,
          matched: data.matched,
          missing: data.missing,
          concerns: data.concerns,
          reasoning: data.reasoning,
          modelId: comparison.modelId,
        },
      });

      return finalize(adjusted, semanticDelta, semantic, semanticSkippedReason, job.id);
    }

    // AI unavailable/invalid: fall back to the deterministic result.
    semanticSkippedReason = comparison.ok ? "unknown" : comparison.code;
  } else {
    semanticSkippedReason = "semantic_disabled";
  }

  await saveMatchAnalysis({
    workspaceId: input.workspaceId,
    jobId: job.id,
    profileId: masterCv.id,
    result: {
      score: deterministic.score,
      band: deterministic.band,
      breakdown: deterministic.breakdown,
      reasons: deterministic.reasons,
      matched: deterministic.matched,
      missing: deterministic.missing,
      concerns: deterministic.concerns,
      dimensions: deterministic.dimensions,
      weights: deterministic.weights,
    },
  });

  return finalize(deterministic, 0, semantic, semanticSkippedReason, job.id);
}

function finalize(
  result: MatchResult,
  semanticDelta: number,
  semantic: AssessmentOutcome["semantic"],
  semanticSkippedReason: string | null,
  jobId: string
): AssessmentOutcome {
  return {
    jobId,
    score: result.score,
    band: result.band,
    deterministicScore: result.score - semanticDelta,
    semanticDelta,
    matched: result.matched,
    missing: result.missing,
    concerns: result.concerns,
    reasons: result.reasons,
    breakdown: result.breakdown,
    semantic,
    semanticSkippedReason,
    assessedAt: new Date(),
  };
}

/** Adapt a `JobInput` into the skill's job shape. */
function toSkillJobInput(job: ReturnType<typeof jobListingToInput>) {
  return {
    title: job.title,
    company: job.company,
    location: job.location,
    description: job.description,
    requirements: job.requirements,
    responsibilities: job.responsibilities,
    skills: job.skills,
    employmentType: job.employmentType,
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
  };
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

// Re-exported for callers that only need the deterministic path.
export { scoreMatch, DEFAULT_WEIGHTS };