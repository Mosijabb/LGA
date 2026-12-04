// ---------------------------------------------------------------------------
// POST /api/jobs/[id]/assess
// ---------------------------------------------------------------------------
// Scores the job's fit against the workspace's Master CV and returns the
// explanation (matched, missing, concerns, reasons). Workspace-scoped.
import { z } from "zod";

import { ok, fail, route } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";
import { assessJobFit } from "@/features/job-discovery/assess-job";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const idSchema = z.string().min(1).max(64);

export const POST = route(async ({ workspace, params }) => {
  const parsed = idSchema.safeParse((await params)?.id);
  if (!parsed.success) return fail(appErrors.validation("A valid job id is required."), 400);

  const assessment = await assessJobFit({ workspaceId: workspace.workspaceId, jobId: parsed.data });
  return ok({ assessment });
});

