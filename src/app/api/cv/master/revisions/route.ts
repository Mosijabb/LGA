// ---------------------------------------------------------------------------
// GET /api/cv/master/revisions
// ---------------------------------------------------------------------------
// List the authenticated workspace's master CV revisions, newest first.
import { z } from "zod";

import { listMasterCvRevisions, parseMasterCvContent } from "@/lib/db/repositories/profile";
import { ok, fail, route } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";
import type { MasterCvRevision } from "@prisma/client";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional(),
  beforeVersion: z.coerce.number().int().min(1).optional(),
});

function serializeRevision(revision: MasterCvRevision) {
  const parsed = parseMasterCvContent(revision.contentJson, { legacyRead: true });
  return {
    id: revision.id,
    masterCvId: revision.masterCvId,
    version: revision.version,
    note: revision.note,
    createdAt: revision.createdAt.toISOString(),
    content: parsed.ok ? parsed.normalized : null,
    contentValid: parsed.ok,
  };
}

export const GET = route(async ({ request, workspace }) => {
  const { searchParams } = new URL(request.url);
  const parsed = querySchema.safeParse({
    limit: searchParams.get("limit") ?? undefined,
    beforeVersion: searchParams.get("beforeVersion") ?? undefined,
  });
  if (!parsed.success) {
    return fail(appErrors.validation("Invalid query parameters."), 400);
  }

  const result = await listMasterCvRevisions(workspace.workspaceId, {
    limit: parsed.data.limit ?? 50,
    beforeVersion: parsed.data.beforeVersion,
  });
  if (!result.ok) return fail(result.error);

  return ok({ revisions: result.data.map(serializeRevision) });
});
