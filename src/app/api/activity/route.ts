import "server-only";

import { headers } from "next/headers";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { z } from "zod";

import { ok, handleRouteError } from "@/lib/api/response";
import { csvList, isoDate, parseQuery } from "@/lib/api/params";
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

const querySchema = z.object({
  q: z.string().max(200).optional(),
  type: csvList(z.enum(["application", "document", "match", "automation"]), 4).optional(),
  status: csvList(z.string().min(1).max(40), 20).optional(),
  jobTitle: z.string().max(200).optional(),
  company: z.string().max(200).optional(),
  dateFrom: isoDate.optional(),
  dateTo: isoDate.optional(),
  sortBy: z.enum(["timestamp", "title", "jobTitle", "status", "fitScore", "type"]).default("timestamp"),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});

function humanize(value: string): string {
  const s = value.replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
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
    const query = parseQuery(request, querySchema, "Invalid activity filters.");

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
        // Own workspaceId: served by the (workspaceId, createdAt) index; the relation
        // filter still requires the parent application to be in this workspace.
        where: { workspaceId: ctx.workspaceId, application: { workspaceId: ctx.workspaceId } },
        orderBy: { createdAt: "desc" },
        take: PER_SOURCE_LIMIT,
        // Metadata only: never load the document `content` just to list it.
        select: {
          id: true,
          kind: true,
          version: true,
          createdAt: true,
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
    const q = (query.q ?? "").trim().toLowerCase();
    const types = query.type ?? [];
    const statuses = query.status ?? [];
    const jobTitle = (query.jobTitle ?? "").trim().toLowerCase();
    const company = (query.company ?? "").trim().toLowerCase();
    const from = query.dateFrom ? new Date(`${query.dateFrom}T00:00:00`) : null;
    const to = query.dateTo ? new Date(`${query.dateTo}T23:59:59.999`) : null;

    const filtered = all.filter((a) => {
      if (types.length && !types.includes(a.type)) return false;
      if (statuses.length && (!a.status || !statuses.includes(a.status))) return false;
      if (jobTitle && !a.jobTitle.toLowerCase().includes(jobTitle)) return false;
      if (company && !a.company.toLowerCase().includes(company)) return false;
      const t = new Date(a.timestamp);
      if (from && t < from) return false;
      if (to && t > to) return false;
      if (q && !`${a.title} ${a.description} ${a.jobTitle} ${a.company}`.toLowerCase().includes(q)) return false;
      return true;
    });

    // ---- sort + paginate ------------------------------------------------------
    const sortBy: keyof ActivityRow = query.sortBy;
    const dir = query.sortDir === "asc" ? 1 : -1;
    filtered.sort((a, b) => {
      const av = a[sortBy];
      const bv = b[sortBy];
      if (av === bv) return 0;
      if (av === undefined || av === "") return 1;
      if (bv === undefined || bv === "") return -1;
      return (typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv))) * dir;
    });

    const { limit, offset } = query;

    return ok({
      activities: filtered.slice(offset, offset + limit),
      total: filtered.length,
      limit,
      offset,
    });
  } catch (err: unknown) {
    logger.error("Failed to fetch activity", { error: err });
    // Pass the error itself: a sign-in error must stay a 401 (a plain string
    // would be normalized to a 500), and internal errors stay generic.
    return handleRouteError(err, { route: "/api/activity" });
  }
}
