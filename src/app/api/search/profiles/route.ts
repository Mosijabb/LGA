import { type NextRequest } from "next/server";
import { z } from "zod";

import { ok, fail, readJson, route } from "@/lib/api/handlers";
import { idParams, parseQuery } from "@/lib/api/params";
import { appErrors } from "@/lib/errors/app-error";
import { createSearchProfile, listSearchProfiles, deleteSearchProfile } from "@/lib/db/repositories/search";

export const dynamic = "force-dynamic";

export const GET = route(async ({ workspace }) => {
  const profiles = await listSearchProfiles(workspace.workspaceId);
  return ok({ profiles });
});

const createSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(500).optional(),
  query: z.string().max(500).optional(),
  keywords: z.array(z.string()).max(50).optional(),
  skills: z.array(z.string()).max(50).optional(),
  companies: z.array(z.string()).max(50).optional(),
  locations: z.array(z.string()).max(50).optional(),
  countries: z.array(z.string()).max(50).optional(),
  remote: z.enum(["REMOTE", "HYBRID", "ON_SITE", "ANY"]).optional(),
  employmentTypes: z.array(z.string()).max(20).optional(),
  seniority: z.string().max(60).optional(),
  publicationDays: z.number().int().min(1).max(365).optional(),
  sourceIds: z.array(z.string()).max(50).optional(),
});

export const POST = route(async ({ request, workspace }) => {
  const body = await readJson(request, createSchema);
  if (!body) return fail(appErrors.validation("Invalid search profile."), 400);
  const created = await createSearchProfile({ workspaceId: workspace.workspaceId, ...body });
  return ok({ profile: created }, { status: 201 });
});

export async function DELETE(request: NextRequest) {
  try {
    const { id } = parseQuery(request, idParams, "A valid profile id is required.");
    // Re-authenticate: `route()` is not applied to DELETE helpers, so resolve context here.
    const { getWorkspaceContext } = await import("@/lib/workspace/context");
    const workspace = await getWorkspaceContext(request);
    if (!workspace.workspaceId) return fail(appErrors.unauthenticated("Please sign in to continue."), 401);
    await deleteSearchProfile(workspace.workspaceId, id);
    return ok({ deleted: true });
  } catch (error) {
    return fail(error);
  }
}