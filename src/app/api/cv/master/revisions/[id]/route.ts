// ---------------------------------------------------------------------------
// GET /api/cv/master/revisions/[id]
// ---------------------------------------------------------------------------
// Fetch a single revision, scoped to the authenticated workspace.
import { getMasterCvRevision, parseMasterCvContent } from "@/lib/db/repositories/profile";
import { ok, fail, route } from "@/lib/api/handlers";
import { idParam } from "@/lib/api/params";
import { appErrors } from "@/lib/errors/app-error";
import type { MasterCvRevision } from "@prisma/client";

export const dynamic = "force-dynamic";

const idSchema = idParam;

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

async function resolveId(params: Promise<Record<string, string>> | undefined): Promise<string> {
  const resolved = await params;
  const parsed = idSchema.safeParse(resolved?.id);
  if (!parsed.success) throw appErrors.validation("A valid revision id is required.");
  return parsed.data;
}

export const GET = route(async ({ workspace, params }) => {
  const id = await resolveId(params);
  const result = await getMasterCvRevision(workspace.workspaceId, id);
  if (!result.ok) return fail(result.error);
  if (!result.data) return fail(appErrors.notFound("Revision not found."), 404);
  return ok({ revision: serializeRevision(result.data) });
});
