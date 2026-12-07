import "server-only";

import { prisma } from "@/lib/db/prisma";
import { humanize } from "@/lib/utils";

const DAY_MS = 24 * 60 * 60 * 1000;

/** "today", "tomorrow", "Dec 8", or "overdue since Dec 6" for a follow-up due date. */
export function dueLabel(dueAt: Date, now: Date): string {
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(dueAt) - startOfDay(now)) / DAY_MS);
  const short = dueAt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  if (days < 0) return `Overdue since ${short}`;
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `Due ${short}`;
}

export interface AttentionItem {
  id: string;
  type: "apply" | "review-document" | "followup" | "failed-run";
  title: string;
  description: string;
  action: { label: string; href: string };
  priority: "high" | "medium" | "low";
  createdAt: string;
}

export async function loadAttentionData(workspaceId: string, now: Date): Promise<AttentionItem[]> {
  const [readyToApply, pendingDocuments, expiringSoon, failedRuns] = await Promise.all([
    // Applications ready to apply (READY_TO_APPLY status)
    prisma.application.findMany({
      where: { workspaceId, status: "READY_TO_APPLY" },
      orderBy: { updatedAt: "desc" },
      take: 10,
      select: {
        id: true,
        job: { select: { id: true, title: true, company: true } },
        status: true,
        updatedAt: true,
      },
    }),
    // Tailored documents waiting for the user's approval: the newest tailored CV
    // of each application at AWAITING_APPROVAL (READY_TO_APPLY ones are listed as
    // "Apply to ..." above). Generated CVs are stored as kind TAILORED_CV.
    prisma.applicationDocument.findMany({
      // Own workspaceId: served by the (workspaceId, createdAt) index; the relation
      // filter still requires the parent application to be in this workspace.
      where: { workspaceId, application: { workspaceId, status: "AWAITING_APPROVAL" }, kind: "TAILORED_CV" },
      distinct: ["applicationId"],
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
        workspaceId,
        completedAt: null,
        dueAt: { lte: new Date(now.getTime() + 3 * DAY_MS) },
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
        workspaceId,
        status: "FAILED",
        startedAt: { gte: new Date(now.getTime() - DAY_MS) },
      },
      orderBy: { startedAt: "desc" },
      take: 5,
      select: { id: true, jobKind: true, errorSummary: true, startedAt: true },
    }),
  ]);

  const items: AttentionItem[] = [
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
        title: `Approve documents for ${app.job.title}`,
        description: `Tailored CV v${d.version} and cover letter for ${app.job.company}`,
        action: { label: "Review", href: `/applications/${app.id}?doc=${d.id}` },
        priority: "high" as const,
        createdAt: d.createdAt.toISOString(),
      };
    }),
    ...expiringSoon.map((f) => ({
      id: `followup-${f.id}`,
      type: "followup" as const,
      title: `${humanize(f.kind)}: ${f.application.job.title}`,
      description: `${dueLabel(f.dueAt, now)} · ${f.application.job.company}`,
      action: { label: "Open", href: `/applications/${f.application.id}` },
      priority: f.dueAt < new Date(now.getTime() + DAY_MS) ? ("high" as const) : ("medium" as const),
      createdAt: f.dueAt.toISOString(),
    })),
    ...failedRuns.map((r) => ({
      id: `run-${r.id}`,
      type: "failed-run" as const,
      title: `Automation failed: ${humanize(r.jobKind)}`,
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

  return items;
}