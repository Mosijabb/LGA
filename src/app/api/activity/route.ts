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

    // Fetch recent activity from multiple sources
    const [appEvents, docEvents, matchEvents, agentRuns] = await Promise.all([
      // Application status changes
      prisma.applicationEvent.findMany({
        where: { workspaceId: ctx.workspaceId },
        orderBy: { createdAt: "desc" },
        take: 20,
        include: {
          application: { select: { id: true, job: { select: { title: true, company: true } } } },
        },
      }),
      // Document generation events
      prisma.applicationDocument.findMany({
        where: { application: { workspaceId: ctx.workspaceId } },
        orderBy: { createdAt: "desc" },
        take: 20,
        include: {
          application: { select: { id: true, job: { select: { title: true, company: true } } } },
        },
      }),
      // Match assessments
      prisma.matchAnalysis.findMany({
        where: { workspaceId: ctx.workspaceId },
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
        where: { workspaceId: ctx.workspaceId },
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

    const activities = [
      ...appEvents.map((e) => ({
        id: `app-${e.id}`,
        type: "application" as const,
        title: `${e.application.job.title} at ${e.application.job.company}`,
        description: `Status changed${e.fromStatus ? ` from ${e.fromStatus}` : ""} to ${e.toStatus}`,
        timestamp: e.createdAt.toISOString(),
        href: `/applications/${e.application.id}`,
        metadata: { status: e.toStatus },
      })),
      ...docEvents.map((d) => ({
        id: `doc-${d.id}`,
        type: "document" as const,
        title: `${d.kind} v${d.version} for ${d.application.job.title}`,
        description: "AI-generated document",
        timestamp: d.createdAt.toISOString(),
        href: `/applications/${d.application.id}?doc=${d.id}`,
        metadata: { kind: d.kind, version: d.version },
      })),
      ...matchEvents.map((m) => ({
        id: `match-${m.id}`,
        type: "match" as const,
        title: `${m.job.title} at ${m.job.company}`,
        description: `Fit score: ${m.score}`,
        timestamp: m.computedAt.toISOString(),
        href: `/jobs?job=${m.job.id}`,
        metadata: { score: m.score },
      })),
      ...agentRuns.map((r) => ({
        id: `run-${r.id}`,
        type: "automation" as const,
        title: r.jobKind.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
        description: r.status === "SUCCEEDED" ? "Completed successfully" : r.status === "FAILED" ? `Failed: ${r.errorSummary ?? "Unknown error"}` : "In progress",
        timestamp: r.startedAt?.toISOString() ?? new Date().toISOString(),
        href: `/agent?run=${r.id}`,
        metadata: { kind: r.jobKind, status: r.status },
      })),
    ]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 50);

    return ok({ activities });
  } catch (err: unknown) {
    logger.error("Failed to fetch activity", { error: err });
    const message = err instanceof Error ? err.message : "Unknown error";
    return handleRouteError(message);
  }
}