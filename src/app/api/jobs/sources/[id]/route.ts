import { z } from "zod";

import { route, ok, fail } from "@/lib/api/handlers";
import { parseIdParam } from "@/lib/api/params";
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
  cursor: z.string().max(2000).nullable().optional(),
});

export const runtime = "nodejs";

export const GET = route(async ({ params, workspace }) => {
  const id = await parseIdParam(params, "A valid job source id is required.");
  const result = await getJobSource(workspace.workspaceId, id);
  if (!result.ok) return fail(toDbError(result.error), result.error.status);
  if (!result.data) return fail(appErrors.notFound("Job source not found."), 404);
  return ok({ source: result.data });
});

export const PUT = route(async ({ request, params, workspace }) => {
  const id = await parseIdParam(params, "A valid job source id is required.");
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

  const result = await updateJobSource(workspace.workspaceId, id, parsed.data);
  if (!result.ok) return fail(toDbError(result.error), result.error.status);
  return ok({ source: result.data });
});

export const DELETE = route(async ({ params, workspace }) => {
  const id = await parseIdParam(params, "A valid job source id is required.");
  const result = await deleteJobSource(workspace.workspaceId, id);
  if (!result.ok) return fail(toDbError(result.error), result.error.status);
  return ok({ deleted: true });
});