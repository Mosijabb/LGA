import "server-only";

import { prisma } from "@/lib/db/prisma";
import { statusLabel } from "@/app/(app)/applications/status";
import { humanize } from "@/lib/utils";

const DOCUMENT_LABEL: Record<string, string> = { TAILORED_CV: "Tailored CV", COVER_LETTER: "Cover letter" };

export interface ActivityItem {
  id: string;
  type: "application" | "document" | "match" | "automation";
  title: string;
  description: string;
  timestamp: string;
  href: string;
  metadata: Record<string, unknown>;
}

export async function loadActivityData(workspaceId: string): Promise<ActivityItem[]> {
  const [appEvents, docEvents, matchEvents, agentRuns] = await Promise.all([
    // Application status changes
    prisma.applicationEvent.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      take: 20,
      include: {
        application: { select: { id: true, job: { select: { title: true, company: true } } } },
      },
    }),
    // Document generation events
    prisma.applicationDocument.findMany({
      // Own workspaceId: served by the (workspaceId, createdAt) index; the relation
      // filter still requires the parent application to be in this workspace.
      where: { workspaceId, application: { workspaceId } },
      orderBy: { createdAt: "desc" },
      take: 20,
      // Metadata only: never load the document `content` just to list it.
      select: {
        id: true,
        kind: true,
        version: true,
        createdAt: true,
        application: { select: { id: true, job: { select: { title: true, company: true } } } },
      },
    }),
    // Match assessments
    prisma.matchAnalysis.findMany({
      where: { workspaceId },
      orderBy: { computedAt: "desc" },
      take: 20,
      select: {
        id: true,
        score: true,
        computedAt: true,
        job: { select: { id: true, title: true, company: true } },
      },
    }),
    // Agent runs
    prisma.agentRun.findMany({
      where: { workspaceId },
      orderBy: { startedAt: "desc" },
      take: 10,
      select: {
        id: true,
        jobKind: true,
        status: true,
        startedAt: true,
        finishedAt: true,
        errorSummary: true,
      },
    }),
  ]);

  const activities: ActivityItem[] = [
    ...appEvents.map((e) => ({
      id: `app-${e.id}`,
      type: "application" as const,
      title: `${e.application.job.title} at ${e.application.job.company}`,
      description: e.fromStatus
        ? `Moved from ${statusLabel(e.fromStatus)} to ${statusLabel(e.toStatus)}`
        : `Added as ${statusLabel(e.toStatus)}`,
      timestamp: e.createdAt.toISOString(),
      href: `/applications/${e.application.id}`,
      metadata: { status: e.toStatus },
    })),
    ...docEvents.map((d) => ({
      id: `doc-${d.id}`,
      type: "document" as const,
      title: `${DOCUMENT_LABEL[d.kind] ?? humanize(d.kind)} v${d.version} for ${d.application.job.title}`,
      description: `Generated for ${d.application.job.company}`,
      timestamp: d.createdAt.toISOString(),
      href: `/applications/${d.application.id}?doc=${d.id}`,
      metadata: { kind: d.kind, version: d.version },
    })),
    ...matchEvents.map((m) => ({
      id: `match-${m.id}`,
      type: "match" as const,
      title: `${m.job.title} at ${m.job.company}`,
      description: `Fit assessed: ${m.score}`,
      timestamp: m.computedAt.toISOString(),
      href: `/jobs?job=${m.job.id}`,
      metadata: { score: m.score },
    })),
    ...agentRuns.map((r) => ({
      id: `run-${r.id}`,
      type: "automation" as const,
      title: r.jobKind.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      description:
        r.status === "SUCCEEDED"
          ? "Completed successfully"
          : r.status === "FAILED"
            ? `Failed: ${r.errorSummary ?? "Unknown error"}`
            : "In progress",
      timestamp: r.startedAt?.toISOString() ?? new Date().toISOString(),
      href: "/activity",
      metadata: { kind: r.jobKind, status: r.status },
    })),
  ]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 50);

  return activities;
}