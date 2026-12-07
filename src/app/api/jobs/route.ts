import { z } from "zod";
import { JobListingStatus, type Prisma } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";
import { ok, fail, route } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";
import { unscoredWindow } from "@/lib/db/score-pagination";

export const dynamic = "force-dynamic";

/** A date filter value must parse; an invalid date would otherwise reach Prisma and 500. */
const dateParam = z
  .string()
  .max(40)
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "Invalid date");

/** One status or several (the table's column filter sends "NEW,SEEN"). */
const statusParam = z
  .string()
  .max(200)
  .transform((v) => v.split(",").map((s) => s.trim()).filter(Boolean))
  .pipe(z.array(z.nativeEnum(JobListingStatus)).max(10));

const querySchema = z.object({
  q: z.string().max(200).optional(),
  minScore: z.coerce.number().int().min(0).max(100).optional(),
  maxScore: z.coerce.number().int().min(0).max(100).optional(),
  status: statusParam.optional(),
  location: z.string().max(200).optional(),
  // Listings store only a tri-state `isRemote` (true / false / unknown), so the
  // filter offers exactly those. HYBRID and ON_SITE are accepted as legacy
  // aliases of NOT_REMOTE (they could never be told apart).
  remote: z.enum(["REMOTE", "NOT_REMOTE", "UNKNOWN", "ANY", "HYBRID", "ON_SITE"]).optional(),
  employmentType: z.string().max(100).optional(),
  sourceId: z.string().max(64).optional(),
  dateFoundFrom: dateParam.optional(),
  dateFoundTo: dateParam.optional(),
  hasApplication: z.enum(["true", "false"]).optional(),
  sortBy: z.enum(["score", "firstSeenAt", "title", "company", "location"]).optional(),
  sortDir: z.enum(["asc", "desc"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const GET = route(async ({ request, workspace }) => {
  const { searchParams } = new URL(request.url);
  const parsed = querySchema.safeParse(Object.fromEntries(searchParams));
  // An invalid filter is a client error. (It used to fall back to an
  // unfiltered first page, silently showing the wrong jobs.)
  if (!parsed.success) return fail(appErrors.validation("Invalid job list query."), 400);
  const query = parsed.data;

  const where: Prisma.JobListingWhereInput = { workspaceId: workspace.workspaceId };

  if (query.q) {
    where.OR = [
      { title: { contains: query.q, mode: "insensitive" } },
      { company: { contains: query.q, mode: "insensitive" } },
      { location: { contains: query.q, mode: "insensitive" } },
    ];
  }
  const scoreBounds: Prisma.IntFilter | undefined =
    query.minScore !== undefined || query.maxScore !== undefined
      ? {
          ...(query.minScore !== undefined ? { gte: query.minScore } : {}),
          ...(query.maxScore !== undefined ? { lte: query.maxScore } : {}),
        }
      : undefined;
  if (scoreBounds) {
    where.matches = { some: { workspaceId: workspace.workspaceId, score: scoreBounds } };
  }
  if (query.status && query.status.length > 0) where.status = { in: query.status };
  if (query.location) where.location = { contains: query.location, mode: "insensitive" };
  if (query.remote === "REMOTE") where.isRemote = true;
  else if (query.remote === "NOT_REMOTE" || query.remote === "HYBRID" || query.remote === "ON_SITE") where.isRemote = false;
  else if (query.remote === "UNKNOWN") where.isRemote = null;
  if (query.employmentType) where.employmentType = query.employmentType;
  if (query.sourceId) where.sourceId = query.sourceId;
  if (query.dateFoundFrom || query.dateFoundTo) {
    where.firstSeenAt = {
      ...(query.dateFoundFrom ? { gte: new Date(query.dateFoundFrom) } : {}),
      ...(query.dateFoundTo ? { lte: new Date(query.dateFoundTo) } : {}),
    };
  }
  if (query.hasApplication === "true") {
    where.applications = { some: {} };
  } else if (query.hasApplication === "false") {
    where.applications = { none: {} };
  }

  // Select only what the list renders. `include` would also load every scalar
  // column, notably `rawPayload` (the full source posting), for each row.
  const select = {
    id: true,
    title: true,
    company: true,
    location: true,
    employmentType: true,
    salaryMin: true,
    salaryMax: true,
    currency: true,
    isRemote: true,
    status: true,
    firstSeenAt: true,
    lastSeenAt: true,
    sourceUrl: true,
    matches: { orderBy: { computedAt: "desc" as const }, take: 1, select: { score: true, band: true } },
    applications: { select: { id: true, status: true }, take: 1 },
    source: { select: { id: true, kind: true, name: true } },
    sourceRefs: { select: { source: { select: { id: true, kind: true, name: true } } }, take: 5 },
  };
  const dir = query.sortDir === "asc" ? "asc" : "desc";

  let sortedJobs;
  let total: number;
  if (query.sortBy === "score") {
    // Ordered in the database, one page at a time. A job has at most one
    // MatchAnalysis per workspace, so the list is: scored jobs by score (ties:
    // newest first), then unscored jobs newest first, in both directions.
    // Previously every matching job id + score was loaded and sorted in memory.
    const { matches: _scoreFilter, ...jobFilter } = where;
    const matchWhere: Prisma.MatchAnalysisWhereInput = {
      workspaceId: workspace.workspaceId,
      ...(scoreBounds ? { score: scoreBounds } : {}),
      job: jobFilter,
    };
    const [scoredRows, scoredCount, totalCount] = await Promise.all([
      prisma.matchAnalysis.findMany({
        where: matchWhere,
        orderBy: [{ score: dir }, { job: { firstSeenAt: "desc" } }, { jobId: "asc" }],
        skip: query.offset,
        take: query.limit,
        select: { jobId: true },
      }),
      prisma.matchAnalysis.count({ where: matchWhere }),
      prisma.jobListing.count({ where }),
    ]);
    total = totalCount;

    // A score bound excludes unscored jobs, so only fill from them without one.
    const window = scoreBounds
      ? null
      : unscoredWindow({ offset: query.offset, limit: query.limit, scoredCount, scoredOnPage: scoredRows.length });
    const unscoredRows = window
      ? await prisma.jobListing.findMany({
          where: { AND: [jobFilter, { matches: { none: { workspaceId: workspace.workspaceId } } }] },
          orderBy: [{ firstSeenAt: "desc" }, { id: "asc" }],
          skip: window.skip,
          take: window.take,
          select: { id: true },
        })
      : [];

    const pageIds = [...scoredRows.map((r) => r.jobId), ...unscoredRows.map((r) => r.id)];
    const rows = pageIds.length
      ? await prisma.jobListing.findMany({ where: { id: { in: pageIds }, workspaceId: workspace.workspaceId }, select })
      : [];
    const byId = new Map(rows.map((r) => [r.id, r]));
    sortedJobs = pageIds.map((id) => byId.get(id)).filter((r): r is (typeof rows)[number] => r !== undefined);
  } else {
    const orderBy = { [query.sortBy || "firstSeenAt"]: dir };
    [sortedJobs, total] = await Promise.all([
      prisma.jobListing.findMany({ where, select, orderBy, skip: query.offset, take: query.limit }),
      prisma.jobListing.count({ where }),
    ]);
  }

  return ok({
    jobs: sortedJobs.map((j) => ({
      id: j.id,
      title: j.title,
      company: j.company,
      location: j.location,
      employmentType: j.employmentType,
      salaryMin: j.salaryMin?.toString() ?? null,
      salaryMax: j.salaryMax?.toString() ?? null,
      currency: j.currency,
      isRemote: j.isRemote,
      status: j.status,
      firstSeenAt: j.firstSeenAt.toISOString(),
      lastSeenAt: j.lastSeenAt.toISOString(),
      sourceUrl: j.sourceUrl,
      source: j.source ? { id: j.source.id, kind: j.source.kind, name: j.source.name } : null,
      sources: j.sourceRefs.map((sr) => ({ id: sr.source.id, kind: sr.source.kind, name: sr.source.name })),
      score: j.matches[0]?.score ?? null,
      band: j.matches[0]?.band ?? null,
      applicationId: j.applications[0]?.id ?? null,
      applicationStatus: j.applications[0]?.status ?? null,
    })),
    total,
    limit: query.limit,
    offset: query.offset,
  });
});