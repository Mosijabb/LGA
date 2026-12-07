import { z } from "zod";

import { route, ok, fail } from "@/lib/api/handlers";
import { parseQuery } from "@/lib/api/params";
import { appErrors } from "@/lib/errors/app-error";
import { toDbError } from "@/lib/db/errors";
import {
  createJobSource,
  listJobSources,
} from "@/lib/db/repositories/job-source";
import { JobSourceType } from "@prisma/client";

const createSourceSchema = z.object({
  kind: z.nativeEnum(JobSourceType),
  name: z.string().min(1).max(100),
  config: z.record(z.string(), z.unknown()).default({}),
  enabled: z.boolean().default(true),
  requestLimit: z.number().int().positive().max(1000).default(50),
});

const listQuerySchema = z.object({
  enabled: z.enum(["true", "false"]).optional(),
  kind: z.nativeEnum(JobSourceType).optional(),
});

export const runtime = "nodejs";

export const GET = route(async ({ request, workspace }) => {
  const { enabled, kind } = parseQuery(request, listQuerySchema);
  const result = await listJobSources({
    workspaceId: workspace.workspaceId,
    enabled: enabled === undefined ? undefined : enabled === "true",
    kind,
  });
  if (!result.ok) return fail(toDbError(result.error), result.error.status);
  return ok({ sources: result.data });
});

export const POST = route(async ({ request, workspace }) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(appErrors.validation("Invalid JSON body."), 400);
  }

  const parsed = createSourceSchema.safeParse(body);
  if (!parsed.success) {
    return fail(appErrors.validation("Invalid source configuration."), 400);
  }

  const result = await createJobSource({
    workspaceId: workspace.workspaceId,
    kind: parsed.data.kind,
    name: parsed.data.name,
    config: parsed.data.config,
    enabled: parsed.data.enabled,
  });

  if (!result.ok) return fail(toDbError(result.error), result.error.status);
  return ok({ source: result.data }, { status: 201 });
});