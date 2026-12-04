// ---------------------------------------------------------------------------
// Match-skill runner: the only place the model is actually called for matching.
// ---------------------------------------------------------------------------
// Kept separate from `skills.ts` (which holds prompts/schemas and is pure, so it
// can be unit-tested) because this module imports the server-only execution
// service. It is imported exclusively by server-side code (route handlers and
// the assessment feature).
import "server-only";

import { runStructured, type AiOutcome } from "@/lib/ai/ai-execute";
import { bandForScore } from "@/lib/matching/engine";
import { logger } from "@/lib/logger";
import {
  buildMatchUserTurn,
  candidateFactsFromContent,
  matchAgainstCvSkill,
  type JobComparison,
  type JobComparisonInput,
} from "./skills";

/**
 * Score ONE job against the workspace's Master CV using the match skill.
 *
 * Adapts the master CV + posting into the skill's input, runs the skill through
 * the shared gateway, and returns the validated comparison. It never persists
 * anything and never invents a score. When AI is unavailable it returns a
 * disabled outcome so the caller can fall back to the deterministic engine.
 */
export async function compareJobToMasterCv(input: {
  content: {
    skills?: unknown;
    employment?: unknown;
    education?: unknown;
    research?: unknown;
    careerObjective?: string | null;
    seniority?: string | null;
    preferences?: Record<string, unknown> | null;
  };
  job: JobComparisonInput["job"];
  /** Workspace id: required by the execution service (records usage + cost). */
  workspaceId: string;
  /** Optional model override (still resolved by the model router's policy). */
  model?: string;
}): Promise<AiOutcome<JobComparison>> {
  const { content, job, workspaceId, model } = input;
  const { candidate } = candidateFactsFromContent(content);

  const outcome = await runStructured<JobComparison>({
    workspaceId,
    task: matchAgainstCvSkill.task,
    messages: [
      { role: "system", content: matchAgainstCvSkill.systemPrompt },
      { role: "user", content: buildMatchUserTurn({ candidate, job }) },
    ],
    responseSchema: matchAgainstCvSkill.responseSchema,
    maxTokens: matchAgainstCvSkill.maxTokens,
    temperature: matchAgainstCvSkill.temperature,
    model,
  });

  if (!outcome.ok) return outcome;

  // Defence in depth: cross-check the model's band agrees with its own score.
  // A disagreement means the provider drifted from the contract, so we treat
  // the whole comparison as invalid rather than silently trust either value.
  const comparison = outcome.data;
  const expectedBand = bandForScore(comparison.semanticScore);
  if (comparison.band !== expectedBand) {
    logger.error("ai.match.bandMismatch", {
      semanticScore: comparison.semanticScore,
      reportedBand: comparison.band,
      computedBand: expectedBand,
    });
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "The AI service returned an inconsistent result. Please try again.",
    };
  }

  return {
    ok: true,
    data: comparison,
    modelId: outcome.modelId,
    promptTokens: outcome.promptTokens,
    completionTokens: outcome.completionTokens,
  };
}