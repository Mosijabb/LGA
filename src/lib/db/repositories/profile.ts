// ---------------------------------------------------------------------------
// Profile (master CV) & CV version repository
// ---------------------------------------------------------------------------
// All access is workspace-scoped. The master CV is the canonical profile;
// generated versions never mutate it.
import { prisma } from "@/lib/db/prisma";
import { toDbError } from "@/lib/db/errors";
import type { CvStatus } from "@prisma/client";

export interface SaveMasterCvInput {
  workspaceId: string;
  content: Record<string, unknown>;
  careerObjective?: string | null;
  preferences?: Record<string, unknown>;
  uploadedByUserId?: string | null;
  note?: string;
}

/**
 * Create or update the master CV for a workspace (one per workspace).
 * Returns the master CV. Content is validated by the caller (Zod) before save.
 */
export async function upsertMasterCv(input: SaveMasterCvInput) {
  try {
    // Ensure no other master is current, then upsert the single master.
    await prisma.masterCv.updateMany({
      where: { workspaceId: input.workspaceId, isCurrent: true },
      data: { isCurrent: false },
    });

    const existing = await prisma.masterCv.findFirst({
      where: { workspaceId: input.workspaceId, isCurrent: true },
    });

    const content = input.content;
    const completeness = computeCompleteness(content);

    if (existing) {
      const updated = await prisma.masterCv.update({
        where: { id: existing.id },
        data: {
          isCurrent: true,
          contentJson: content as object,
          careerObjective: input.careerObjective ?? null,
          preferencesJson: (input.preferences ?? {}) as object,
          completeness,
        },
      });
      await recordRevision(existing.id, content, input.note);
      return updated;
    }

    const created = await prisma.masterCv.create({
      data: {
        workspaceId: input.workspaceId,
        isCurrent: true,
        contentJson: content as object,
        careerObjective: input.careerObjective ?? null,
        preferencesJson: (input.preferences ?? {}) as object,
        completeness,
        uploadedByUserId: input.uploadedByUserId ?? null,
      },
    });
    await recordRevision(created.id, content, input.note ?? "Initial profile");
    return created;
  } catch (error) {
    throw toDbError(error, { operation: "upsertMasterCv" });
  }
}

async function recordRevision(masterCvId: string, content: Record<string, unknown>, note?: string) {
  const last = await prisma.masterCvRevision.findMany({
    where: { masterCvId },
    orderBy: { version: "desc" },
    take: 1,
    select: { version: true },
  });
  await prisma.masterCvRevision.create({
    data: {
      masterCvId,
      version: (last[0]?.version ?? 0) + 1,
      contentJson: content as object,
      note: note ?? null,
    },
  });
}

export async function getMasterCv(workspaceId: string) {
  try {
    return await prisma.masterCv.findFirst({ where: { workspaceId, isCurrent: true } });
  } catch (error) {
    throw toDbError(error, { operation: "getMasterCv" });
  }
}

export async function getCandidateProfile(workspaceId: string) {
  try {
    return await prisma.candidateProfile.findFirst({ where: { workspaceId } });
  } catch (error) {
    throw toDbError(error, { operation: "getCandidateProfile" });
  }
}

/** Persist the normalized profile snapshot used for matching. */
export async function saveCandidateProfile(
  workspaceId: string,
  masterCvId: string,
  profileJson: unknown,
  skillsJson: unknown,
  seniority: string | null
) {
  try {
    return await prisma.candidateProfile.upsert({
      where: { workspaceId_masterCvId: { workspaceId, masterCvId } },
      update: { profileJson: profileJson as object, skillsJson: skillsJson as object, seniority },
      create: { workspaceId, masterCvId, profileJson: profileJson as object, skillsJson: skillsJson as object, seniority },
    });
  } catch (error) {
    throw toDbError(error, { operation: "saveCandidateProfile" });
  }
}

/** Persist a deterministic match analysis for a job. */
export async function saveMatchAnalysis(input: {
  workspaceId: string;
  jobId: string;
  profileId?: string | null;
  result: {
    score: number;
    band: string;
    breakdown: Record<string, number>;
    reasons: string[];
    matched: string[];
    missing: string[];
    concerns: string[];
    dimensions: unknown[];
    weights: Record<string, number>;
  };
  semanticDelta?: number | null;
  semanticJson?: unknown;
}) {
  try {
    return await prisma.matchAnalysis.upsert({
      where: { workspaceId_jobId: { workspaceId: input.workspaceId, jobId: input.jobId } },
      update: {
        profileId: input.profileId ?? null,
        score: input.result.score,
        band: input.result.band as never,
        breakdownJson: input.result.breakdown as object,
        reasonsJson: input.result.reasons as object,
        matchedJson: input.result.matched as object,
        missingJson: input.result.missing as object,
        concernsJson: input.result.concerns as object,
        evidenceJson: input.result.dimensions as object,
        weightsJson: input.result.weights as object,
        semanticDelta: input.semanticDelta ?? null,
        semanticJson: (input.semanticJson ?? null) as object,
        computedAt: new Date(),
      },
      create: {
        workspaceId: input.workspaceId,
        jobId: input.jobId,
        profileId: input.profileId ?? null,
        score: input.result.score,
        band: input.result.band as never,
        breakdownJson: input.result.breakdown as object,
        reasonsJson: input.result.reasons as object,
        matchedJson: input.result.matched as object,
        missingJson: input.result.missing as object,
        concernsJson: input.result.concerns as object,
        evidenceJson: input.result.dimensions as object,
        weightsJson: input.result.weights as object,
        semanticDelta: input.semanticDelta ?? null,
        semanticJson: (input.semanticJson ?? null) as object,
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "saveMatchAnalysis" });
  }
}

/** Rough profile completeness from the structured content's populated sections. */
export function computeCompleteness(content: Record<string, unknown>): number {
  const sections = [
    Array.isArray(content.summary) || typeof content.summary === "string",
    Array.isArray(content.experience) && (content.experience as unknown[]).length > 0,
    Array.isArray(content.education) && (content.education as unknown[]).length > 0,
    Array.isArray(content.skills) && (content.skills as unknown[]).length > 0,
    Array.isArray(content.publications) && (content.publications as unknown[]).length > 0,
    Array.isArray(content.certifications) && (content.certifications as unknown[]).length > 0,
    Array.isArray(content.languages) && (content.languages as unknown[]).length > 0,
  ];
  const filled = sections.filter(Boolean).length;
  return Math.round((filled / sections.length) * 100);
}

export type { CvStatus };
