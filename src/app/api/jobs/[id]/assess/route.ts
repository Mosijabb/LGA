// ---------------------------------------------------------------------------
// POST /api/jobs/[id]/assess
// ---------------------------------------------------------------------------
// Scores the job's fit against the workspace's Master CV and returns the
// explanation (matched, missing, concerns, reasons). Workspace-scoped.
//
// Default is the deterministic assessment (no AI, no cost). Send
// `{ "semantic": true }` (JSON body) to additionally run the evidence-based
// semantic skill and fold in a small, clamped bounded delta. The deterministic
// result is always produced; the semantic step only adds to it.
import { z } from "zod";

import { ok, fail, route } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";
import { assessJobFit } from "@/features/job-discovery/assess-job";
import { assessJobWithSemantic } from "@/features/job-intelligence/assess-job-semantic";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const idSchema = z.string().min(1).max(64);
const bodySchema = z.object({ semantic: z.boolean().optional() }).nullable().optional();

export const POST = route(async ({ request, workspace, params }) => {
  const parsed = idSchema.safeParse((await params)?.id);
  if (!parsed.success) return fail(appErrors.validation("A valid job id is required."), 400);

  const body = (await request.json().catch(() => null)) as unknown;
  const parsedBody = bodySchema.safeParse(body);
  const useSemantic = parsedBody.success === true && parsedBody.data?.semantic === true;

  if (!useSemantic) {
    const assessment = await assessJobFit({ workspaceId: workspace.workspaceId, jobId: parsed.data });
    return ok({ assessment, semantic: false });
  }

  const combined = await assessJobWithSemantic({
    workspaceId: workspace.workspaceId,
    jobId: parsed.data,
    useSemantic: true,
  });
  return ok({ assessment: combined, semantic: true });
});

