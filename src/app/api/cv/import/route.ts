// ---------------------------------------------------------------------------
// CV import API
// ---------------------------------------------------------------------------
//   POST /api/cv/import   multipart upload (field "file"); validates, stores the
//                         original, extracts text, returns the import status.
//   GET  /api/cv/import   list this workspace's imports (no text).
//
// The workspace comes only from the authenticated session. Processing runs
// inside the request; nothing relies on work continuing after the response.
import { getAppEnv } from "@/lib/env/app";
import { listCvImports } from "@/lib/db/repositories/cv-import";
import { ok, fail, route } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";
import { MULTIPART_OVERHEAD_BYTES } from "@/features/cv-management/import/constants";
import { importCvDocument } from "@/features/cv-management/import/pipeline";
import { serializeCvImport } from "@/features/cv-management/import/serialize";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Parsing a CV can take several seconds; allow headroom on Vercel.
export const maxDuration = 60;

export const GET = route(async ({ workspace }) => {
  const result = await listCvImports(workspace.workspaceId);
  if (!result.ok) return fail(result.error);
  return ok({ imports: result.data.map(serializeCvImport) });
});

export const POST = route(async ({ request, workspace }) => {
  const maxBytes = getAppEnv().LGA_CV_MAX_UPLOAD_BYTES;

  // Reject oversized bodies before buffering anything (cheap early check; the
  // exact size is enforced again on the real bytes).
  const declaredLength = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes + MULTIPART_OVERHEAD_BYTES) {
    return fail(appErrors.payloadTooLarge("The file is too large."), 413);
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    return fail(appErrors.validation("Upload the file as multipart/form-data."), 400);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail(appErrors.validation("The upload could not be read."), 400);
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return fail(appErrors.validation("No file was provided."), 400);
  }
  if (file.size > maxBytes) {
    return fail(appErrors.payloadTooLarge("The file is too large."), 413);
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const result = await importCvDocument({
    workspaceId: workspace.workspaceId,
    filename: file.name,
    declaredMimeType: file.type,
    bytes,
  });

  return ok(
    { import: serializeCvImport(result.record), deduplicated: result.deduplicated },
    { status: result.deduplicated ? 200 : 201 }
  );
});
