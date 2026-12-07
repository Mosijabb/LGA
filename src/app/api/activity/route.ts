import "server-only";

import { headers } from "next/headers";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { ok, handleRouteError } from "@/lib/api/response";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

/** How many recent records of each kind are merged into the activity log. */
const PER_SOURCE_LIMIT = 200;

type ActivityType = "application" | "document" | "match" | "automation";

interface ActivityRow {
  id: string;
  type: ActivityType;
  title: string;
  description: string;
  timestamp: string;
  href: string;
  jobTitle: string;
  company: string;
  status?: string;
  fitScore?: number;
  metadata: Record<string, unknown>;
}

const SORTABLE = new Set(["timestamp", "title", "jobTitle", "status", "fitScore", "type"]);

function humanize(value: string): string {
  const s = value.replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Read one query value; the table's column filters send arrays as "a,b". */
function list(value: string | null): string[] {
  return (value ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

/**
 * GET /api/activity
 *
 * Merges recent application events, generated documents, fit assessments and
 * agent runs into one log, then filters, sorts and paginates it.
 *
 * Query: q, type, status, jobTitle, company, dateFrom, dateTo (YYYY-MM-DD),
 * sortBy (timestamp | title | jobTitle | status | fitScore | type), sortDir,
 * limit (1-200, default 50), offset.
 */
export async function GET(request: Request) {
  try {
    const ctx = await getWorkspaceContext(new Request("http://localhost", { headers: await headers() }));
    const params = new URL(request.url).searchParams;

    const [appEvents, docEvents, matchEvents, agentRuns] = await Promise.all([
      prisma.applicationEvent.findMany({
        where: { workspaceId: ctx.workspaceId },
        orderBy: { createdAt: "desc" },
        take: PER_SOURCE_LIMIT,
        include: {
          application: { select: { id: true, job: { select: { title: true, company: true } } } },
        },
      }),
      prisma.applicationDocument.findMany({
        where: { application: { workspaceId: ctx.workspaceId } },
        orderBy: { createdAt: "desc" },
        take: PER_SOURCE_LIMIT,
        include: {
          application: { select: { id: true, status: true, job: { select: { title: true, company: true } } } },
        },
      }),
      prisma.matchAnalysis.findMany({
        where: { workspaceId: ctx.workspaceId },
        orderBy: { computedAt: "desc" },
        take: PER_SOURCE_LIMIT,
        select: {
          id: true,
          score: true,
          computedAt: true,
          job: { select: { id: true, title: true, company: true } },
        },
      }),
      prisma.agentRun.findMany({
        where: { workspaceId: ctx.workspaceId },
        orderBy: { startedAt: "desc" },
        take: PER_SOURCE_LIMIT,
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

    const all: ActivityRow[] = [
      ...appEvents.map((e) => ({
        id: `app-${e.id}`,
        type: "application" as const,
        title: `${e.application.job.title} at ${e.application.job.company}`,
        description: e.fromStatus
          ? `Moved from ${humanize(e.fromStatus)} to ${humanize(e.toStatus)}`
          : `Moved to ${humanize(e.toStatus)}`,
        timestamp: e.createdAt.toISOString(),
        href: `/applications/${e.application.id}`,
        jobTitle: e.application.job.title,
        company: e.application.job.company,
        status: e.toStatus,
        metadata: { status: e.toStatus },
      })),
      ...docEvents.map((d) => ({
        id: `doc-${d.id}`,
        type: "document" as const,
        title: `${humanize(d.kind)} v${d.version} for ${d.application.job.title}`,
        description: "Generated document",
        timestamp: d.createdAt.toISOString(),
        href: `/applications/${d.application.id}?doc=${d.id}`,
        jobTitle: d.application.job.title,
        company: d.application.job.company,
        status: d.application.status,
        metadata: { kind: d.kind, version: d.version },
      })),
      ...matchEvents.map((m) => ({
        id: `match-${m.id}`,
        type: "match" as const,
        title: `${m.job.title} at ${m.job.company}`,
        description: `Fit assessed: ${m.score}`,
        timestamp: m.computedAt.toISOString(),
        href: `/jobs?job=${m.job.id}`,
        jobTitle: m.job.title,
        company: m.job.company,
        fitScore: m.score,
        metadata: { score: m.score },
      })),
      ...agentRuns.map((r) => ({
        id: `run-${r.id}`,
        type: "automation" as const,
        title: humanize(r.jobKind),
        description:
          r.status === "SUCCEEDED"
            ? "Completed successfully"
            : r.status === "FAILED"
              ? `Failed: ${r.errorSummary ?? "Unknown error"}`
              : "In progress",
        timestamp: r.startedAt?.toISOString() ?? new Date().toISOString(),
        href: "/activity",
        jobTitle: "",
        company: "",
        status: r.status,
        metadata: { kind: r.jobKind, status: r.status },
      })),
    ];

    // ---- filters --------------------------------------------------------------
    const q = (params.get("q") ?? "").trim().toLowerCase();
    const types = list(params.get("type"));
    const statuses = list(params.get("status"));
    const jobTitle = (params.get("jobTitle") ?? "").trim().toLowerCase();
    const company = (params.get("company") ?? "").trim().toLowerCase();
    const from = params.get("dateFrom") ? new Date(`${params.get("dateFrom")}T00:00:00`) : null;
    const to = params.get("dateTo") ? new Date(`${params.get("dateTo")}T23:59:59.999`) : null;

    const filtered = all.filter((a) => {
      if (types.length && !types.includes(a.type)) return false;
      if (statuses.length && (!a.status || !statuses.includes(a.status))) return false;
      if (jobTitle && !a.jobTitle.toLowerCase().includes(jobTitle)) return false;
      if (company && !a.company.toLowerCase().includes(company)) return false;
      const t = new Date(a.timestamp);
      if (from && !Number.isNaN(from.getTime()) && t < from) return false;
      if (to && !Number.isNaN(to.getTime()) && t > to) return false;
      if (q && !`${a.title} ${a.description} ${a.jobTitle} ${a.company}`.toLowerCase().includes(q)) return false;
      return true;
    });

    // ---- sort + paginate ------------------------------------------------------
    const sortBy = SORTABLE.has(params.get("sortBy") ?? "") ? (params.get("sortBy") as keyof ActivityRow) : "timestamp";
    const dir = params.get("sortDir") === "asc" ? 1 : -1;
    filtered.sort((a, b) => {
      const av = a[sortBy];
      const bv = b[sortBy];
      if (av === bv) return 0;
      if (av === undefined || av === "") return 1;
      if (bv === undefined || bv === "") return -1;
      return (typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv))) * dir;
    });

    const limit = Math.min(200, Math.max(1, Number(params.get("limit")) || 50));
    const offset = Math.max(0, Number(params.get("offset")) || 0);

    return ok({
      activities: filtered.slice(offset, offset + limit),
      total: filtered.length,
      limit,
      offset,
    });
  } catch (err: unknown) {
    logger.error("Failed to fetch activity", { error: err });
    const message = err instanceof Error ? err.message : "Unknown error";
    return handleRouteError(message);
  }
}
