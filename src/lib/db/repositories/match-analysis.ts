/**
 * MatchAnalysis repository — workspace-scoped CRUD for job-profile match scores.
 */

import "server-only";

import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@prisma/client";
import { dbCall, workspaceFilter } from "./base";
import type { DbResult } from "@/lib/db/errors";
import type { MatchAnalysis, MatchBand } from "@prisma/client";

export interface CreateMatchAnalysisInput {
  workspaceId: string;
  jobId: string;
  profileId?: string | null;
  score: number;
  band: MatchBand;
  breakdownJson: Record<string, unknown>;
  evidenceJson: Record<string, unknown>;
  matchedJson: Record<string, unknown>;
  missingJson: Record<string, unknown>;
  concernsJson: Record<string, unknown>;
  reasonsJson: Record<string, unknown>;
  weightsJson: Record<string, unknown>;
  semanticDelta?: number | null;
  semanticJson?: Record<string, unknown> | null;
}

/** List match analyses for a workspace, optionally by job or profile. */
export async function listMatchAnalyses(
  workspaceId: string,
  filters?: { jobId?: string; profileId?: string; minScore?: number }
): Promise<DbResult<MatchAnalysis[]>> {
  return dbCall(
    () =>
      prisma.matchAnalysis.findMany({
        where: {
          ...workspaceFilter(workspaceId),
          ...(filters?.jobId ? { jobId: filters.jobId } : {}),
          ...(filters?.profileId ? { profileId: filters.profileId } : {}),
          ...(filters?.minScore !== undefined
            ? { score: { gte: filters.minScore } }
            : {}),
        },
        orderBy: { score: "desc" },
      }),
    { operation: "listMatchAnalyses", workspaceId }
  );
}

/** Get a match analysis by id (workspace-scoped). */
export async function getMatchAnalysis(
  workspaceId: string,
  id: string
): Promise<DbResult<MatchAnalysis | null>> {
  return dbCall(
    () =>
      prisma.matchAnalysis.findFirst({
        where: { ...workspaceFilter(workspaceId), id },
      }),
    { operation: "getMatchAnalysis", workspaceId, analysisId: id }
  );
}

/** Get match analysis by (workspaceId, jobId) — unique per job. */
export async function getMatchAnalysisByJob(
  workspaceId: string,
  jobId: string
): Promise<DbResult<MatchAnalysis | null>> {
  return dbCall(
    () =>
      prisma.matchAnalysis.findFirst({
        where: { ...workspaceFilter(workspaceId), jobId },
      }),
    { operation: "getMatchAnalysisByJob", workspaceId, jobId }
  );
}

/** Column values shared by create and update (JSON payloads are identical). */
function matchAnalysisPayload(input: CreateMatchAnalysisInput) {
  return {
    profileId: input.profileId ?? null,
    score: input.score,
    band: input.band,
    breakdownJson: input.breakdownJson as unknown as Prisma.InputJsonValue,
    evidenceJson: input.evidenceJson as unknown as Prisma.InputJsonValue,
    matchedJson: input.matchedJson as unknown as Prisma.InputJsonValue,
    missingJson: input.missingJson as unknown as Prisma.InputJsonValue,
    concernsJson: input.concernsJson as unknown as Prisma.InputJsonValue,
    reasonsJson: input.reasonsJson as unknown as Prisma.InputJsonValue,
    weightsJson: input.weightsJson as unknown as Prisma.InputJsonValue,
    semanticDelta: input.semanticDelta ?? null,
    semanticJson: (input.semanticJson ?? null) as unknown as
      | Prisma.InputJsonValue
      | Prisma.NullableJsonNullValueInput
      | undefined,
  };
}

/** Create or update a match analysis for a job. */
export async function upsertMatchAnalysis(
  input: CreateMatchAnalysisInput
): Promise<DbResult<MatchAnalysis>> {
  return dbCall(
    async () => {
      const existing = await prisma.matchAnalysis.findFirst({
        where: {
          ...workspaceFilter(input.workspaceId),
          jobId: input.jobId,
        },
      });

      if (existing) {
        return prisma.matchAnalysis.update({
          where: { id: existing.id },
          data: { ...matchAnalysisPayload(input), computedAt: new Date() },
        });
      }

      return prisma.matchAnalysis.create({
        data: {
          workspaceId: input.workspaceId,
          jobId: input.jobId,
          ...matchAnalysisPayload(input),
        },
      });
    },
    { operation: "upsertMatchAnalysis", workspaceId: input.workspaceId, jobId: input.jobId }
  );
}

/**
 * Number of match rows written per `$transaction`. A chunk is one database round
 * trip, so a 50-job match is a couple of round trips instead of 100 individual
 * ones (the N+1 the previous per-job `upsertMatchAnalysis` loop produced).
 */
export const MATCH_WRITE_CHUNK_SIZE = 25;

/**
 * Upsert many match analyses in chunked transactions.
 *
 * Each chunk is a single `$transaction` of `upsert`s against the
 * `(workspaceId, jobId)` unique key, so repeated matches are idempotent while
 * the number of round trips scales with chunks, not jobs. Returns the number of
 * rows written.
 */
export async function bulkUpsertMatchAnalyses(
  inputs: CreateMatchAnalysisInput[]
): Promise<DbResult<{ written: number }>> {
  const first = inputs[0];
  if (!first) {
    return { ok: true, data: { written: 0 } };
  }
  const { workspaceId } = first;
  return dbCall(
    async () => {
      const computedAt = new Date();
      let written = 0;
      for (let offset = 0; offset < inputs.length; offset += MATCH_WRITE_CHUNK_SIZE) {
        const chunk = inputs.slice(offset, offset + MATCH_WRITE_CHUNK_SIZE);
        await prisma.$transaction(
          chunk.map((input) =>
            prisma.matchAnalysis.upsert({
              where: { workspaceId_jobId: { workspaceId: input.workspaceId, jobId: input.jobId } },
              create: {
                workspaceId: input.workspaceId,
                jobId: input.jobId,
                ...matchAnalysisPayload(input),
              },
              update: { ...matchAnalysisPayload(input), computedAt },
            })
          )
        );
        written += chunk.length;
      }
      return { written };
    },
    { operation: "bulkUpsertMatchAnalyses", workspaceId, count: inputs.length }
  );
}

/** Delete a match analysis (workspace-scoped). */
export async function deleteMatchAnalysis(
  workspaceId: string,
  id: string
): Promise<DbResult<MatchAnalysis>> {
  return dbCall(
    () =>
      prisma.matchAnalysis.delete({
        where: { ...workspaceFilter(workspaceId), id },
      }),
    { operation: "deleteMatchAnalysis", workspaceId, analysisId: id }
  );
}