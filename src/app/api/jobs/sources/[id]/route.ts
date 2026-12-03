import { z } from "zod";

import { route, ok, fail } from "@/lib/api/handlers";
import { toDbError } from "@/lib/db/errors";
import { appErrors } from "@/lib/errors/app-error";
import {
  deleteJobSource,
  getJobSource,
  updateJobSource,
} from "@/lib/db/repositories/job-source";

const updateSourceSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  config: z.record(z.string(), z.unknown()).optional(),
  enabled: z.boolean().optional(),
  cursor: z.string().nullable().optional(),
});

export const runtime = "nodejs";

export const GET = route(async ({ params, workspace }) => {
  const resolvedParams = await params;
  const { id } = resolvedParams!;
  const result = await getJobSource(workspace.workspaceId, String(id));
  if (!result.ok) return fail(toDbError(result.error), result.error.status);
  if (!result.data) return fail(appErrors.notFound("Job source not found."), 404);
  return ok({ source: result.data });
});

export const PUT = route(async ({ request, params, workspace }) => {
  const resolvedParams = await params;
  const { id } = resolvedParams!;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(appErrors.validation("Invalid JSON body."), 400);
  }

  const parsed = updateSourceSchema.safeParse(body);
  if (!parsed.success) {
    return fail(appErrors.validation("Invalid update data."), 400);
  }

  const result = await updateJobSource(workspace.workspaceId, String(id), parsed.data);
  if (!result.ok) return fail(toDbError(result.error), result.error.status);
  return ok({ source: result.data });
});

export const DELETE = route(async ({ params, workspace }) => {
  const resolvedParams = await params;
  const { id } = resolvedParams!;
  const result = await deleteJobSource(workspace.workspaceId, String(id));
  if (!result.ok) return fail(toDbError(result.error), result.error.status);
  return ok({ deleted: true });
});