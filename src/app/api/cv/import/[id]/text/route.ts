// ---------------------------------------------------------------------------
// GET /api/cv/import/[id]/text
// ---------------------------------------------------------------------------
// Returns the extracted text for inspection. Only available once extraction
// succeeded; the (potentially large) text is never part of the status payload.
// The response is marked non-cacheable because it contains personal data.
import { z } from "zod";

import { getCvImportText } from "@/lib/db/repositories/cv-import";
import { ok, fail, route } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const idSchema = z.string().min(1).max(64);

export const GET = route(async ({ workspace, params }) => {
  const parsed = idSchema.safeParse((await params)?.id);
  if (!parsed.success) return fail(appErrors.validation("A valid import id is required."), 400);

  const result = await getCvImportText(workspace.workspaceId, parsed.data);
  if (!result.ok) return fail(result.error);
  if (!result.data) return fail(appErrors.notFound("Import not found."), 404);

  if (result.data.status !== "EXTRACTED" || result.data.text === null) {
    return fail(appErrors.notFound("No extracted text is available for this import."), 404);
  }

  return ok(
    { id: parsed.data, text: result.data.text, characterCount: result.data.text.length },
    { headers: { "Cache-Control": "private, no-store" } }
  );
});
