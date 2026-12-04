// ---------------------------------------------------------------------------
// Master CV API routes
// ---------------------------------------------------------------------------
// Workspace-isolated master CV endpoints. The workspace is derived exclusively
// from the authenticated session; no client input can select or spoof one.
//
//   GET    /api/cv/master               -> current master CV (404 if none)
//   POST   /api/cv/master               -> create (201); 409 if it exists
//   PATCH  /api/cv/master               -> update; appends a revision on change
//   GET    /api/cv/master/revisions     -> revision list (newest first)
//   GET    /api/cv/master/revisions/:id -> single revision
//
// Content is a full snapshot validated with `masterCvContentSchema`. Revisions
// are append-only (no update/delete endpoints exist). No hard deletion.
import { z } from "zod";

import {
  createMasterCv,
  getMasterCv,
  getMasterCvContent,
  updateMasterCv,
  parseMasterCvContent,
  type UpdateMasterCvInput,
} from "@/lib/db/repositories/profile";
import { ok, fail, route } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";
import type { MasterCv, MasterCvRevision } from "@prisma/client";

export const dynamic = "force-dynamic";

/** Request body for creating the master CV. */
const createMasterCvBodySchema = z.object({
  content: z.record(z.string(), z.unknown()),
  careerObjective: z.string().max(4000).optional(),
  preferences: z.record(z.string(), z.unknown()).optional(),
  note: z.string().max(500).optional(),
});

/** Request body for updating the master CV. `content` is a full snapshot. */
const updateMasterCvBodySchema = z.object({
  content: z.record(z.string(), z.unknown()).optional(),
  careerObjective: z.string().max(4000).nullable().optional(),
  preferences: z.record(z.string(), z.unknown()).optional(),
  note: z.string().max(500).optional(),
});

/** Convert a Zod failure into the API's structured validation error. */
function validationError(error: z.ZodError) {
  return fail(
    appErrors.validation("Invalid request body.", {
      issues: error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
        code: issue.code,
      })),
    }),
    400
  );
}

function notFound() {
  return fail(appErrors.notFound("Master CV not found."), 404);
}

/** Shape a master CV row for the API (content validated, not stripped). */
function serializeMasterCv(masterCv: MasterCv) {
  const parsed = parseMasterCvContent(masterCv.contentJson, { legacyRead: true });
  return {
    id: masterCv.id,
    workspaceId: masterCv.workspaceId,
    isCurrent: masterCv.isCurrent,
    completeness: masterCv.completeness,
    careerObjective: masterCv.careerObjective,
    uploadedByUserId: masterCv.uploadedByUserId,
    uploadedAt: masterCv.uploadedAt.toISOString(),
    updatedAt: masterCv.updatedAt.toISOString(),
    content: parsed.ok ? parsed.normalized : null,
    contentValid: parsed.ok,
  };
}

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

export const GET = route(async ({ workspace }) => {
  const result = await getMasterCvContent(workspace.workspaceId);
  if (!result.ok) return fail(result.error);
  if (!result.data) return notFound();
  return ok({ masterCv: serializeMasterCv(result.data.masterCv) });
});

export const POST = route(async ({ request, workspace }) => {
  const body = await request.json().catch(() => null);
  const parsedBody = createMasterCvBodySchema.safeParse(body);
  if (!parsedBody.success) return validationError(parsedBody.error);

  const existing = await getMasterCv(workspace.workspaceId);
  if (existing.ok && existing.data) return fail(appErrors.notFound("Master CV already exists."), 409);

  const parsed = parseMasterCvContent(parsedBody.data.content);
  if (!parsed.ok) return validationError(parsed.error as z.ZodError);

  const result = await createMasterCv({
    workspaceId: workspace.workspaceId,
    content: parsed.normalized,
    careerObjective: parsedBody.data.careerObjective ?? null,
    preferences: parsedBody.data.preferences,
    actorUserId: workspace.user.id,
    note: parsedBody.data.note,
  });
  if (!result.ok) return fail(result.error);
  return ok({ masterCv: serializeMasterCv(result.data) }, { status: 201 });
});

export const PATCH = route(async ({ request, workspace }) => {
  const body = await request.json().catch(() => null);
  const parsedBody = updateMasterCvBodySchema.safeParse(body);
  if (!parsedBody.success) return validationError(parsedBody.error);

  const input: UpdateMasterCvInput = {
    workspaceId: workspace.workspaceId,
    content: parsedBody.data.content,
    careerObjective: parsedBody.data.careerObjective,
    preferences: parsedBody.data.preferences,
    note: parsedBody.data.note,
    actorUserId: workspace.user.id,
  };

  if (parsedBody.data.content !== undefined) {
    const parsed = parseMasterCvContent(parsedBody.data.content);
    if (!parsed.ok) return validationError(parsed.error as z.ZodError);
    input.content = parsed.normalized;
  }

  const result = await updateMasterCv(input);
  if (!result.ok) return fail(result.error);

  if (!result.data.changed) {
    const current = await getMasterCv(workspace.workspaceId);
    if (!current.ok) return fail(current.error);
    return ok({
      masterCv: current.data ? serializeMasterCv(current.data) : null,
      revision: null,
      changed: false,
    });
  }

  return ok({
    masterCv: serializeMasterCv(result.data.masterCv),
    revision: result.data.revision ? serializeRevision(result.data.revision) : null,
    changed: true,
  });
});
