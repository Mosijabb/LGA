import "server-only";

import { prisma } from "@/lib/db/prisma";

export interface AutomationStatusData {
  status: "running" | "active" | "paused";
  automationEnabled: boolean;
  currentStep: string | null;
  progress: number | undefined;
  lastRun: {
    status: string;
    kind: string;
    startedAt: string;
    completedAt: string | null;
    error: string | null;
  } | null;
  jobCounts: Record<string, number>;
}

export async function loadAutomationStatusData(workspaceId: string): Promise<AutomationStatusData> {
  const [runningAgent, recentRuns, jobCounts] = await Promise.all([
    // Check for currently running agent
    prisma.agentRun.findFirst({
      where: { workspaceId, status: "RUNNING" },
      orderBy: { startedAt: "desc" },
      select: { id: true, jobKind: true, startedAt: true, currentStep: true, progressJson: true },
    }),
    // Recent agent runs
    prisma.agentRun.findMany({
      where: { workspaceId },
      orderBy: { startedAt: "desc" },
      take: 5,
      select: { id: true, jobKind: true, status: true, startedAt: true, finishedAt: true, errorSummary: true },
    }),
    // Job counts for context
    prisma.jobListing.groupBy({
      by: ["status"],
      where: { workspaceId },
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
        startedAt: lastRun.startedAt?.toISOString() ?? "",
        completedAt: lastRun.finishedAt?.toISOString() ?? null,
        error: lastRun.errorSummary,
      }
    : null;

  // Extract progress from progressJson
  const progress = runningAgent?.progressJson
    ? (runningAgent.progressJson as Record<string, unknown>).percent as number | undefined
    : undefined;

  return {
    status,
    automationEnabled,
    currentStep: runningAgent?.currentStep ?? null,
    progress,
    lastRun: lastRunSummary,
    jobCounts: Object.fromEntries(jobCounts.map((j) => [j.status, j._count._all])),
  };
}