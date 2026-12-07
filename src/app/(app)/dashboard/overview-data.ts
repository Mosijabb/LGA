import "server-only";

import { prisma } from "@/lib/db/prisma";
import { getOrCreateWorkspaceSettings } from "@/lib/db/repositories/workspace-settings";
import { APPLICATION_STATUSES } from "@/app/(app)/applications/status";

export const DAY_MS = 24 * 60 * 60 * 1000;
export const WEEKS = 8;
export const DEADLINE_WINDOW_DAYS = 30;
const TERMINAL_STATUSES: readonly string[] = ["REJECTED", "WITHDRAWN", "ARCHIVED", "OFFER"];

/** Monday 00:00 (local time) of the week containing `date`. */
export function startOfWeek(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

export interface OverviewData {
  minFitScore: number;
  hasMasterCv: boolean;
  jobCount: number;
  assessedCount: number;
  averageFit: number | null;
  countByStatus: Map<string, number>;
  activeApplications: number;
  readyCount: number;
  bestMatches: Array<{ id: string; score: number; job: { id: string; title: string; company: string; location: string | null } }>;
  deadlines: Array<{
    id: string;
    kind: string;
    dueAt: Date;
    application: { id: string; job: { title: string; company: string } };
  }>;
  weekly: number[];
  weekLabels: string[];
  activity: Array<{
    id: string;
    toStatus: string;
    createdAt: Date;
    application: { job: { title: string; company: string } };
  }>;
}

/**
 * Loads every Overview figure in one parallel batch. The caller resolves the
 * workspace, so this function stays free of request handling.
 */
export async function loadOverviewData(workspaceId: string, now: Date): Promise<OverviewData> {
  const currentWeek = startOfWeek(now);
  const windowStart = new Date(currentWeek.getTime() - (WEEKS - 1) * 7 * DAY_MS);
  const deadlineEnd = new Date(now.getTime() + DEADLINE_WINDOW_DAYS * DAY_MS);

  const [settings, jobCount, fitStats, groups, bestMatches, deadlines, appliedRows, activity, masterCv] =
    await Promise.all([
      getOrCreateWorkspaceSettings(workspaceId),
      prisma.jobListing.count({ where: { workspaceId } }),
      prisma.matchAnalysis.aggregate({ where: { workspaceId }, _count: { _all: true }, _avg: { score: true } }),
      prisma.application.groupBy({ by: ["status"], where: { workspaceId }, _count: { _all: true } }),
      prisma.matchAnalysis.findMany({
        where: { workspaceId, job: { applications: { none: {} } } },
        orderBy: { score: "desc" },
        take: 5,
        select: {
          id: true,
          score: true,
          job: { select: { id: true, title: true, company: true, location: true } },
        },
      }),
      prisma.followUp.findMany({
        where: { workspaceId, completedAt: null, dueAt: { gte: now, lte: deadlineEnd } },
        orderBy: { dueAt: "asc" },
        take: 5,
        select: {
          id: true,
          kind: true,
          dueAt: true,
          application: { select: { id: true, job: { select: { title: true, company: true } } } },
        },
      }),
      prisma.application.findMany({
        where: { workspaceId, appliedAt: { gte: windowStart } },
        select: { appliedAt: true },
      }),
      prisma.applicationEvent.findMany({
        where: { workspaceId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          toStatus: true,
          createdAt: true,
          application: { select: { job: { select: { title: true, company: true } } } },
        },
      }),
      prisma.masterCv.findFirst({ where: { workspaceId, isCurrent: true }, select: { id: true } }),
    ]);

  const countByStatus = new Map(groups.map((g) => [g.status as string, g._count._all]));

  const weekly = Array.from({ length: WEEKS }, () => 0);
  for (const row of appliedRows) {
    if (!row.appliedAt) continue;
    const weeksAgo = Math.round((currentWeek.getTime() - startOfWeek(row.appliedAt).getTime()) / (7 * DAY_MS));
    const index = WEEKS - 1 - weeksAgo;
    if (index >= 0 && index < WEEKS) weekly[index] = (weekly[index] ?? 0) + 1;
  }
  const weekLabels = weekly.map((_, i) =>
    new Date(windowStart.getTime() + i * 7 * DAY_MS).toLocaleDateString("en-US", { month: "short", day: "numeric" })
  );

  const activeApplications = APPLICATION_STATUSES.filter((s) => !TERMINAL_STATUSES.includes(s.id)).reduce(
    (sum, s) => sum + (countByStatus.get(s.id) ?? 0),
    0
  );

  return {
    minFitScore: settings.ok ? settings.data.minFitScore : 60,
    hasMasterCv: Boolean(masterCv),
    jobCount,
    assessedCount: fitStats._count._all,
    averageFit: fitStats._avg.score === null ? null : Math.round(fitStats._avg.score),
    countByStatus,
    activeApplications,
    readyCount: countByStatus.get("READY_TO_APPLY") ?? 0,
    bestMatches,
    deadlines,
    weekly,
    weekLabels,
    activity,
  };
}
