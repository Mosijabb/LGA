import { z } from "zod";

import { prisma } from "@/lib/db/prisma";
import { ok, route } from "@/lib/api/handlers";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  q: z.string().optional(),
  minScore: z.coerce.number().int().min(0).max(100).optional(),
  maxScore: z.coerce.number().int().min(0).max(100).optional(),
  status: z.string().optional(),
  location: z.string().optional(),
  remote: z.enum(["REMOTE", "HYBRID", "ON_SITE", "ANY"]).optional(),
  employmentType: z.string().optional(),
  sourceId: z.string().optional(),
  dateFoundFrom: z.string().optional(),
  dateFoundTo: z.string().optional(),
  hasApplication: z.enum(["true", "false"]).optional(),
  sortBy: z.enum(["score", "firstSeenAt", "title", "company", "location"]).optional(),
  sortDir: z.enum(["asc", "desc"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const GET = route(async ({ request, workspace }) => {
  const { searchParams } = new URL(request.url);
  const parsed = querySchema.safeParse(Object.fromEntries(searchParams));
  const query = parsed.success ? parsed.data : { limit: 50, offset: 0 };

  const where: Record<string, unknown> = { workspaceId: workspace.workspaceId };

  if (query.q) {
    where.OR = [
      { title: { contains: query.q, mode: "insensitive" } },
      { company: { contains: query.q, mode: "insensitive" } },
      { location: { contains: query.q, mode: "insensitive" } },
    ];
  }
  if (query.minScore !== undefined || query.maxScore !== undefined) {
    where.matches = {
      some: {
        score: {
          ...(query.minScore !== undefined ? { gte: query.minScore } : {}),
          ...(query.maxScore !== undefined ? { lte: query.maxScore } : {}),
        },
      },
    };
  }
  if (query.status) where.status = query.status;
  if (query.location) where.location = { contains: query.location, mode: "insensitive" };
  if (query.remote) where.isRemote = query.remote === "REMOTE";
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

  const include = {
    matches: { orderBy: { computedAt: "desc" as const }, take: 1, select: { score: true, band: true } },
    applications: { select: { id: true, status: true }, take: 1 },
    source: { select: { id: true, kind: true, name: true } },
    sourceRefs: { select: { source: { select: { id: true, kind: true, name: true } } }, take: 5 },
  };
  const dir = query.sortDir === "asc" ? "asc" : "desc";

  let sortedJobs;
  let total: number;
  if (query.sortBy === "score") {
    // MatchAnalysis is a list relation, which Prisma cannot order by. Rank every
    // matching job id by score first (a light query), then load only the page,
    // so the order holds across pages. Unscored jobs go last either way.
    const ranked = await prisma.jobListing.findMany({
      where,
      select: { id: true, firstSeenAt: true, matches: { orderBy: { computedAt: "desc" }, take: 1, select: { score: true } } },
    });
    ranked.sort((a, b) => {
      const sa = a.matches[0]?.score;
      const sb = b.matches[0]?.score;
      if (sa === undefined && sb === undefined) return b.firstSeenAt.getTime() - a.firstSeenAt.getTime();
      if (sa === undefined) return 1;
      if (sb === undefined) return -1;
      if (sa !== sb) return dir === "asc" ? sa - sb : sb - sa;
      return b.firstSeenAt.getTime() - a.firstSeenAt.getTime();
    });
    total = ranked.length;
    const pageIds = ranked.slice(query.offset, query.offset + query.limit).map((j) => j.id);
    const rows = await prisma.jobListing.findMany({ where: { id: { in: pageIds } }, include });
    const byId = new Map(rows.map((r) => [r.id, r]));
    sortedJobs = pageIds.map((id) => byId.get(id)).filter((r): r is (typeof rows)[number] => r !== undefined);
  } else {
    const orderBy = { [query.sortBy || "firstSeenAt"]: dir };
    [sortedJobs, total] = await Promise.all([
      prisma.jobListing.findMany({ where, include, orderBy, skip: query.offset, take: query.limit }),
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