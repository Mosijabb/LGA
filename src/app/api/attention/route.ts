import "server-only";

import { headers } from "next/headers";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { ok, handleRouteError } from "@/lib/api/response";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const ctx = await getWorkspaceContext(new Request("http://localhost", { headers: await headers() }));

    // Fetch attention items: applications needing review, CVs needing approval, etc.
    const [readyToApply, pendingDocuments, expiringSoon, failedRuns] = await Promise.all([
      // Applications ready to apply (READY_TO_APPLY status)
      prisma.application.findMany({
        where: { workspaceId: ctx.workspaceId, status: "READY_TO_APPLY" },
        orderBy: { updatedAt: "desc" },
        take: 10,
        select: {
          id: true,
          job: { select: { id: true, title: true, company: true } },
          status: true,
          updatedAt: true,
        },
      }),
      // Generated documents awaiting review (draft status - filter by CvStatus.DRAFT)
      prisma.applicationDocument.findMany({
        // Own workspaceId: served by the (workspaceId, createdAt) index; the relation
        // filter still requires the parent application to be in this workspace.
        where: { workspaceId: ctx.workspaceId, application: { workspaceId: ctx.workspaceId }, kind: "CV" },
        orderBy: { createdAt: "desc" },
        take: 10,
        // Metadata only: never load the document `content` just to list it.
        select: {
          id: true,
          kind: true,
          version: true,
          createdAt: true,
          application: { select: { id: true, job: { select: { title: true, company: true } } } },
        },
      }),
      // Follow-ups due in the next 3 days
      prisma.followUp.findMany({
        where: {
          workspaceId: ctx.workspaceId,
          completedAt: null,
          dueAt: { lte: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000) },
        },
        orderBy: { dueAt: "asc" },
        take: 10,
        select: {
          id: true,
          kind: true,
          dueAt: true,
          application: { select: { id: true, job: { select: { title: true, company: true } } } },
        },
      }),
      // Failed agent runs in the last 24h
      prisma.agentRun.findMany({
        where: {
          workspaceId: ctx.workspaceId,
          status: "FAILED",
          startedAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        },
        orderBy: { startedAt: "desc" },
        take: 5,
        select: { id: true, jobKind: true, errorSummary: true, startedAt: true },
      }),
    ]);

    const items = [
      ...readyToApply.map((a) => ({
        id: `apply-${a.id}`,
        type: "apply" as const,
        title: `Apply to ${a.job.title} at ${a.job.company}`,
        description: "Application is ready to submit",
        action: { label: "Review & Apply", href: `/applications/${a.id}` },
        priority: "high" as const,
        createdAt: a.updatedAt.toISOString(),
      })),
      ...pendingDocuments.map((d) => {
        const app = d.application as { id: string; job: { title: string; company: string } };
        return {
          id: `doc-${d.id}`,
          type: "review-document" as const,
          title: `Review ${d.kind} v${d.version} for ${app.job.title}`,
          description: "AI-generated document needs your review",
          action: { label: "Review", href: `/applications/${app.id}?doc=${d.id}` },
          priority: "high" as const,
          createdAt: d.createdAt.toISOString(),
        };
      }),
      ...expiringSoon.map((f) => ({
        id: `followup-${f.id}`,
        type: "followup" as const,
        title: `${f.kind} for ${f.application.job.title}`,
        description: `Due ${new Date(f.dueAt).toLocaleDateString()}`,
        action: { label: "Complete", href: `/applications/${f.application.id}` },
        priority: f.dueAt < new Date(Date.now() + 24 * 60 * 60 * 1000) ? ("high" as const) : ("medium" as const),
        createdAt: f.dueAt.toISOString(),
      })),
      ...failedRuns.map((r) => ({
        id: `run-${r.id}`,
        type: "failed-run" as const,
        title: `Automation failed: ${r.jobKind}`,
        description: r.errorSummary ?? "Unknown error",
        action: { label: "View details", href: "/activity" },
        priority: "high" as const,
        createdAt: r.startedAt?.toISOString() ?? new Date().toISOString(),
      })),
    ]
      .sort((a, b) => {
        const priorityOrder = { high: 0, medium: 1, low: 2 };
        if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
          return priorityOrder[a.priority] - priorityOrder[b.priority];
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      })
      .slice(0, 20);

    return ok({ items });
  } catch (err: unknown) {
    logger.error("Failed to fetch attention items", { error: err });
    // Pass the error itself: a sign-in error must stay a 401 (a plain string
    // would be normalized to a 500), and internal errors stay generic.
    return handleRouteError(err, { route: "/api/attention" });
  }
}