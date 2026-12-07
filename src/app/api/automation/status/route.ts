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

    const [runningAgent, recentRuns, jobCounts] = await Promise.all([
      // Check for currently running agent
      prisma.agentRun.findFirst({
        where: { workspaceId: ctx.workspaceId, status: "RUNNING" },
        orderBy: { startedAt: "desc" },
        select: { id: true, jobKind: true, startedAt: true, currentStep: true, progressJson: true },
      }),
      // Recent agent runs
      prisma.agentRun.findMany({
        where: { workspaceId: ctx.workspaceId },
        orderBy: { startedAt: "desc" },
        take: 5,
        select: { id: true, jobKind: true, status: true, startedAt: true, finishedAt: true, errorSummary: true },
      }),
      // Job counts for context
      prisma.jobListing.groupBy({
        by: ["status"],
        where: { workspaceId: ctx.workspaceId },
        _count: { _all: true },
      }),
    ]);

    // For now, automation is always enabled if there are any agents
    const automationEnabled = true;
    const status = runningAgent
      ? "running"
      : automationEnabled
      ? "active"
      : "paused";

    const lastRun = recentRuns[0];
    const lastRunSummary = lastRun
      ? {
          status: lastRun.status,
          kind: lastRun.jobKind,
          startedAt: lastRun.startedAt,
          completedAt: lastRun.finishedAt,
          error: lastRun.errorSummary,
        }
      : null;

    // Extract progress from progressJson
    const progress = runningAgent?.progressJson
      ? (runningAgent.progressJson as Record<string, unknown>).percent as number | undefined
      : undefined;

    return ok({
      status,
      automationEnabled,
      currentStep: runningAgent?.currentStep ?? null,
      progress,
      lastRun: lastRunSummary,
      jobCounts: Object.fromEntries(jobCounts.map((j) => [j.status, j._count._all])),
    });
  } catch (err: unknown) {
    logger.error("Failed to fetch automation status", { error: err });
    // Pass the error itself: a sign-in error must stay a 401 (a plain string
    // would be normalized to a 500), and internal errors stay generic.
    return handleRouteError(err, { route: "/api/automation/status" });
  }
}