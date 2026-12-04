// ---------------------------------------------------------------------------
// POST /api/jobs/[id]/prepare
// ---------------------------------------------------------------------------
// Generates a tailored CV and cover letter for a job that meets the workspace's
// fit threshold and marks its application READY_TO_APPLY. Nothing is submitted.
// Ineligible jobs (unassessed or below threshold) return a validation error and
// create no records.
import { z } from "zod";

import { ok, fail, route } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";
import { prepareApplicationForJob } from "@/features/applications/prepare-application";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const idSchema = z.string().min(1).max(64);

export const POST = route(async ({ workspace, params }) => {
  const parsed = idSchema.safeParse((await params)?.id);
  if (!parsed.success) return fail(appErrors.validation("A valid job id is required."), 400);

  const result = await prepareApplicationForJob({
    workspaceId: workspace.workspaceId,
    jobId: parsed.data,
    actorUserId: workspace.user.id,
  });
  return ok({ preparation: result }, { status: 201 });
});

