// ---------------------------------------------------------------------------
// GET /api/applications/[id]
// ---------------------------------------------------------------------------
// Application detail for the authenticated workspace: job, fit assessment,
// status history and the latest version of each generated document.
import { z } from "zod";

import { prisma } from "@/lib/db/prisma";
import { ok, fail, route } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const idSchema = z.string().min(1).max(64);

export const GET = route(async ({ workspace, params }) => {
  const parsed = idSchema.safeParse((await params)?.id);
  if (!parsed.success) return fail(appErrors.validation("A valid application id is required."), 400);

  const application = await prisma.application.findFirst({
    where: { id: parsed.data, workspaceId: workspace.workspaceId },
    include: {
      job: true,
      events: { orderBy: { createdAt: "asc" } },
      documents: { orderBy: [{ kind: "asc" }, { version: "desc" }] },
    },
  });
  if (!application) return fail(appErrors.notFound("Application not found."), 404);

  const assessment = await prisma.matchAnalysis.findFirst({
    where: { jobId: application.jobId, workspaceId: workspace.workspaceId },
  });

  // Latest version per document kind. Older versions stay stored, but the
  // detail view presents only the current one.
  const latest = new Map<string, (typeof application.documents)[number]>();
  for (const doc of application.documents) {
    if (!latest.has(doc.kind)) latest.set(doc.kind, doc);
  }

  return ok({
    application: {
      id: application.id,
      status: application.status,
      note: application.note,
      appliedAt: application.appliedAt,
      createdAt: application.createdAt,
      updatedAt: application.updatedAt,
      sourceUrl: application.sourceUrl,
      job: {
        id: application.job.id,
        title: application.job.title,
        company: application.job.company,
        location: application.job.location,
        sourceUrl: application.job.sourceUrl,
        description: readDescription(application.job.rawPayload),
      },
      assessment: assessment
        ? {
            score: assessment.score,
            band: assessment.band,
            matched: asStringArray(assessment.matchedJson),
            missing: asStringArray(assessment.missingJson),
            concerns: asStringArray(assessment.concernsJson),
            reasons: asStringArray(assessment.reasonsJson),
            breakdown: assessment.breakdownJson,
            computedAt: assessment.computedAt,
          }
        : null,
      events: application.events.map((e) => ({
        id: e.id,
        fromStatus: e.fromStatus,
        toStatus: e.toStatus,
        note: e.note,
        createdAt: e.createdAt,
      })),
      documents: [...latest.values()].map((d) => ({
        id: d.id,
        kind: d.kind,
        version: d.version,
        title: d.title,
        format: d.format,
        content: d.content,
        updatedAt: d.updatedAt,
      })),
    },
  });
});

function readDescription(raw: unknown): string {
  const record = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return typeof record.description === "string" ? record.description : "";
}

/** Assessment lists are stored as plain JSON string arrays by `saveMatchAnalysis`. */
function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

