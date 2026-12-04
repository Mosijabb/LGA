// ---------------------------------------------------------------------------
// POST /api/cv/master/from-import
// ---------------------------------------------------------------------------
// Creates or updates the workspace's Master CV from an extracted CV import.
// Body: { importId: string }. Workspace comes only from the session.
import { z } from "zod";

import { ok, fail, route } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";
import { buildMasterCvFromImport } from "@/features/cv-management/master-from-import";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bodySchema = z.object({ importId: z.string().min(1).max(64) });

export const POST = route(async ({ request, workspace }) => {
  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return fail(appErrors.validation("A valid importId is required."), 400);
  }

  const result = await buildMasterCvFromImport({
    workspaceId: workspace.workspaceId,
    importId: parsed.data.importId,
    actorUserId: workspace.user.id,
  });

  return ok({
    created: result.created,
    changed: result.changed,
    recognizedSections: result.recognizedSections,
    unparsedCount: result.unparsedCount,
    masterCvId: result.masterCv.id,
    completeness: result.masterCv.completeness,
  });
});

