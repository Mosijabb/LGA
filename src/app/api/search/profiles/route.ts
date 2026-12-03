import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { ok, fail, readJson, route } from "@/lib/api/handlers";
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
  if (!body) return fail(new Error("Invalid search profile"), 400);
  const created = await createSearchProfile({ workspaceId: workspace.workspaceId, ...body });
  return ok({ profile: created }, { status: 201 });
});

export async function DELETE(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    if (!id) return fail(new Error("Missing id"), 400);
    // Re-authenticate: `route()` is not applied to DELETE helpers, so resolve context here.
    const { getWorkspaceContext } = await import("@/lib/workspace/context");
    const workspace = await getWorkspaceContext(request);
    if (!workspace.workspaceId) return fail(new Error("UNAUTHENTICATED"), 401);
    await deleteSearchProfile(workspace.workspaceId, id);
    return NextResponse.json(ok({ deleted: true }));
  } catch (error) {
    return fail(error);
  }
}