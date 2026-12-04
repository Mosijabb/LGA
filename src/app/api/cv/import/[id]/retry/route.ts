// ---------------------------------------------------------------------------
// POST /api/cv/import/[id]/retry
// ---------------------------------------------------------------------------
// Re-runs extraction from the stored original, only where that is safe:
// transient failures (timeout, storage read, unexpected parser error). Finished
// imports are returned unchanged; permanent failures (encrypted/corrupt file,
// OCR required) are not retried. The claim is atomic, so double-clicks and
// concurrent retries process the document at most once.
import { z } from "zod";

import { ok, fail, route } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";
import { retryCvImport } from "@/features/cv-management/import/pipeline";
import { serializeCvImport } from "@/features/cv-management/import/serialize";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const idSchema = z.string().min(1).max(64);

export const POST = route(async ({ workspace, params }) => {
  const parsed = idSchema.safeParse((await params)?.id);
  if (!parsed.success) return fail(appErrors.validation("A valid import id is required."), 400);

  const result = await retryCvImport(workspace.workspaceId, parsed.data);
  return ok({ import: serializeCvImport(result.record), outcome: result.outcome });
});
