/**
 * MatchAnalysis repository — workspace-scoped CRUD for job-profile match scores.
 */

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
        const updated = await prisma.matchAnalysis.update({
          where: { id: existing.id },
          data: {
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
            semanticJson: (input.semanticJson ?? null) as unknown as Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput | undefined,
            profileId: input.profileId ?? null,
            computedAt: new Date(),
          },
        });
        return updated;
      }

      return prisma.matchAnalysis.create({
        data: {
          workspaceId: input.workspaceId,
          jobId: input.jobId,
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
          semanticJson: (input.semanticJson ?? null) as unknown as Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput | undefined,
        },
      });
    },
    { operation: "upsertMatchAnalysis", workspaceId: input.workspaceId, jobId: input.jobId }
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