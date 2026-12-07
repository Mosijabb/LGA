/**
 * CandidateProfile repository — workspace-scoped CRUD for candidate profiles
 * used by the matching engine (separate from MasterCv so matching can be
 * recomputed against different snapshots).
 */

import "server-only";

import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@prisma/client";
import { dbCall, workspaceFilter } from "./base";
import type { DbResult } from "@/lib/db/errors";
import type { CandidateProfile } from "@prisma/client";

export interface CreateCandidateProfileInput {
  workspaceId: string;
  masterCvId: string;
  profileJson: Record<string, unknown>;
  skillsJson?: Record<string, unknown>;
  seniority?: string | null;
}

/** Get or create a candidate profile for a workspace+masterCV pair. */
export async function upsertCandidateProfile(
  input: CreateCandidateProfileInput
): Promise<DbResult<CandidateProfile>> {
  return dbCall(
    async () => {
      const existing = await prisma.candidateProfile.findFirst({
        where: {
          ...workspaceFilter(input.workspaceId),
          masterCvId: input.masterCvId,
        },
      });

      if (existing) {
        return prisma.candidateProfile.update({
          where: { id: existing.id },
          data: {
            profileJson: input.profileJson as unknown as Prisma.InputJsonValue,
            skillsJson: (input.skillsJson ?? {}) as unknown as Prisma.InputJsonValue,
            seniority: input.seniority ?? null,
            updatedAt: new Date(),
          },
        });
      }

      return prisma.candidateProfile.create({
        data: {
          workspaceId: input.workspaceId,
          masterCvId: input.masterCvId,
          profileJson: input.profileJson as unknown as Prisma.InputJsonValue,
          skillsJson: (input.skillsJson ?? {}) as unknown as Prisma.InputJsonValue,
          seniority: input.seniority ?? null,
        },
      });
    },
    { operation: "upsertCandidateProfile", workspaceId: input.workspaceId }
  );
}

/** Get candidate profile by workspace+masterCV. */
export async function getCandidateProfile(
  workspaceId: string,
  masterCvId: string
): Promise<DbResult<CandidateProfile | null>> {
  return dbCall(
    () =>
      prisma.candidateProfile.findFirst({
        where: {
          ...workspaceFilter(workspaceId),
          masterCvId,
        },
      }),
    { operation: "getCandidateProfile", workspaceId, masterCvId }
  );
}

/** List candidate profiles for a workspace. */
export async function listCandidateProfiles(
  workspaceId: string
): Promise<DbResult<CandidateProfile[]>> {
  return dbCall(
    () =>
      prisma.candidateProfile.findMany({
        where: workspaceFilter(workspaceId),
        orderBy: { updatedAt: "desc" },
      }),
    { operation: "listCandidateProfiles", workspaceId }
  );
}

/** Delete a candidate profile (workspace-scoped). */
export async function deleteCandidateProfile(
  workspaceId: string,
  id: string
): Promise<DbResult<CandidateProfile>> {
  return dbCall(
    () =>
      prisma.candidateProfile.delete({
        where: { ...workspaceFilter(workspaceId), id },
      }),
    { operation: "deleteCandidateProfile", workspaceId, profileId: id }
  );
}