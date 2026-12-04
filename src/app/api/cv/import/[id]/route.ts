// ---------------------------------------------------------------------------
// GET /api/cv/import/[id]
// ---------------------------------------------------------------------------
// Import and extraction status for one document, scoped to the authenticated
// workspace. Deliberately excludes the extracted text (see ./text).
import { z } from "zod";

import { getCvImport } from "@/lib/db/repositories/cv-import";
import { ok, fail, route } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";
import { serializeCvImport } from "@/features/cv-management/import/serialize";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const idSchema = z.string().min(1).max(64);

export const GET = route(async ({ workspace, params }) => {
  const parsed = idSchema.safeParse((await params)?.id);
  if (!parsed.success) return fail(appErrors.validation("A valid import id is required."), 400);

  const result = await getCvImport(workspace.workspaceId, parsed.data);
  if (!result.ok) return fail(result.error);
  // Same response for "missing" and "belongs to another workspace".
  if (!result.data) return fail(appErrors.notFound("Import not found."), 404);
  return ok({ import: serializeCvImport(result.data) });
});
