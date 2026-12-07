/**
 * WorkspaceSettings repository: per-workspace fit threshold and search
 * preferences. One row per workspace, created lazily with safe defaults so a new
 * workspace works without any setup step. Workspace-scoped by construction.
 */

import "server-only";

import { prisma } from "@/lib/db/prisma";
import { dbCall } from "./base";
import type { DbResult } from "@/lib/db/errors";
import type { WorkspaceSettings } from "@prisma/client";
import { toSearchPreferences, type SearchPreferences } from "@/lib/matching/preferences";
import { logger } from "@/lib/logger";

export const DEFAULT_MIN_FIT_SCORE = 60;
export const MIN_FIT_SCORE_BOUNDS = { min: 0, max: 100 } as const;

export interface WorkspaceSettingsPatch {
  minFitScore?: number;
  keywords?: string[];
  locations?: string[];
  remotePreference?: "REMOTE" | "HYBRID" | "ON_SITE" | "ANY";
  employmentTypes?: string[];
  excludedCompanies?: string[];
  excludedKeywords?: string[];
  salaryMin?: number | null;
  salaryMax?: number | null;
  currency?: string | null;
}

/**
 * Return the workspace's settings, creating the default row on first access.
 * Reads first so page loads do not issue a write on every request.
 */
export async function getOrCreateWorkspaceSettings(workspaceId: string): Promise<DbResult<WorkspaceSettings>> {
  return dbCall(
    async () => {
      const existing = await prisma.workspaceSettings.findUnique({ where: { workspaceId } });
      if (existing) return existing;
      return prisma.workspaceSettings.upsert({
        where: { workspaceId },
        create: { workspaceId, minFitScore: DEFAULT_MIN_FIT_SCORE },
        update: {},
      });
    },
    { operation: "getOrCreateWorkspaceSettings", workspaceId }
  );
}

/**
 * The workspace's exclusions and salary range, as discovery and matching apply
 * them. A database error yields no preferences (and a log line) rather than
 * failing a discovery or match run.
 */
export async function loadSearchPreferences(workspaceId: string): Promise<SearchPreferences> {
  const result = await getOrCreateWorkspaceSettings(workspaceId);
  if (!result.ok) {
    logger.warn("workspace_settings.preferences_unavailable", { workspaceId, code: result.error.code });
    return toSearchPreferences(null);
  }
  return toSearchPreferences(result.data);
}

/** Update the workspace's settings. Only the provided fields change. */
export async function updateWorkspaceSettings(
  workspaceId: string,
  patch: WorkspaceSettingsPatch
): Promise<DbResult<WorkspaceSettings>> {
  return dbCall(
    () =>
      prisma.workspaceSettings.upsert({
        where: { workspaceId },
        create: {
          workspaceId,
          minFitScore: patch.minFitScore ?? DEFAULT_MIN_FIT_SCORE,
          keywords: patch.keywords ?? [],
          locations: patch.locations ?? [],
          remotePreference: patch.remotePreference ?? "ANY",
          employmentTypes: patch.employmentTypes ?? [],
          excludedCompanies: patch.excludedCompanies ?? [],
          excludedKeywords: patch.excludedKeywords ?? [],
          salaryMin: patch.salaryMin ?? null,
          salaryMax: patch.salaryMax ?? null,
          currency: patch.currency ?? null,
        },
        update: {
          ...(patch.minFitScore !== undefined ? { minFitScore: patch.minFitScore } : {}),
          ...(patch.keywords !== undefined ? { keywords: patch.keywords } : {}),
          ...(patch.locations !== undefined ? { locations: patch.locations } : {}),
          ...(patch.remotePreference !== undefined ? { remotePreference: patch.remotePreference } : {}),
          ...(patch.employmentTypes !== undefined ? { employmentTypes: patch.employmentTypes } : {}),
          ...(patch.excludedCompanies !== undefined ? { excludedCompanies: patch.excludedCompanies } : {}),
          ...(patch.excludedKeywords !== undefined ? { excludedKeywords: patch.excludedKeywords } : {}),
          ...(patch.salaryMin !== undefined ? { salaryMin: patch.salaryMin } : {}),
          ...(patch.salaryMax !== undefined ? { salaryMax: patch.salaryMax } : {}),
          ...(patch.currency !== undefined ? { currency: patch.currency } : {}),
        },
      }),
    { operation: "updateWorkspaceSettings", workspaceId }
  );
}

