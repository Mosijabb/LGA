import { z } from "zod";

import { route, ok, fail } from "@/lib/api/handlers";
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

export const runtime = "nodejs";

export const GET = route(async ({ request, workspace }) => {
  const { enabled, kind } = Object.fromEntries(
    new URL(request.url).searchParams.entries()
  );
  const result = await listJobSources({
    workspaceId: workspace.workspaceId,
    enabled: enabled === "true" ? true : enabled === "false" ? false : undefined,
    kind: kind ?? undefined,
  });
  if (!result.ok) return fail(toDbError(result.error), result.error.status);
  return ok({ sources: result.data });
});

export const POST = route(async ({ request, workspace }) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail({ message: "Invalid JSON body." } as never, 400);
  }

  const parsed = createSourceSchema.safeParse(body);
  if (!parsed.success) {
    return fail({ message: "Invalid source configuration." } as never, 400);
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