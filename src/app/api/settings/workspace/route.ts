// ---------------------------------------------------------------------------
// /api/settings/workspace
// ---------------------------------------------------------------------------
//   GET   -> workspace settings (creates defaults on first access)
//   PATCH -> update the minimum fit score and search preferences
// Workspace-scoped. The fit threshold is validated to 0-100.
import { z } from "zod";
import type { WorkspaceSettings } from "@prisma/client";

import { ok, fail, route } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";
import {
  getOrCreateWorkspaceSettings,
  updateWorkspaceSettings,
  MIN_FIT_SCORE_BOUNDS,
} from "@/lib/db/repositories/workspace-settings";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const patchSchema = z
  .object({
    minFitScore: z.number().int().min(MIN_FIT_SCORE_BOUNDS.min).max(MIN_FIT_SCORE_BOUNDS.max).optional(),
    keywords: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    locations: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
    remotePreference: z.enum(["REMOTE", "HYBRID", "ON_SITE", "ANY"]).optional(),
    employmentTypes: z
      .array(z.enum(["FULL_TIME", "PART_TIME", "CONTRACT", "INTERNSHIP", "APPRENTICESHIP", "TEMPORARY", "OTHER"]))
      .max(7)
      .optional(),
    excludedCompanies: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
    excludedKeywords: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
    salaryMin: z.number().int().min(0).optional().nullable(),
    salaryMax: z.number().int().min(0).optional().nullable(),
    currency: z.string().length(3).optional().nullable(),
  })
  .strict();

function serialize(settings: WorkspaceSettings) {
  return {
    minFitScore: settings.minFitScore,
    keywords: settings.keywords,
    locations: settings.locations,
    remotePreference: settings.remotePreference,
    employmentTypes: settings.employmentTypes,
    excludedCompanies: settings.excludedCompanies,
    excludedKeywords: settings.excludedKeywords,
    salaryMin: settings.salaryMin != null ? Number(settings.salaryMin) : null,
    salaryMax: settings.salaryMax != null ? Number(settings.salaryMax) : null,
    currency: settings.currency,
  };
}

export const GET = route(async ({ workspace }) => {
  const result = await getOrCreateWorkspaceSettings(workspace.workspaceId);
  if (!result.ok) return fail(result.error);
  return ok({ settings: serialize(result.data) });
});

export const PATCH = route(async ({ request, workspace }) => {
  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return fail(
      appErrors.validation("Invalid settings. The minimum fit score must be a whole number from 0 to 100.", {
        issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      }),
      400
    );
  }

  const result = await updateWorkspaceSettings(workspace.workspaceId, parsed.data);
  if (!result.ok) return fail(result.error);
  return ok({ settings: serialize(result.data) });
});

