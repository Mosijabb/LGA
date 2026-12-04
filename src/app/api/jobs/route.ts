import { z } from "zod";

import { prisma } from "@/lib/db/prisma";
import { ok, route } from "@/lib/api/handlers";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  q: z.string().optional(),
  minScore: z.coerce.number().int().min(0).max(100).optional(),
  status: z.string().optional(),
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
    ];
  }
  if (query.status) where.status = query.status;

  const jobs = await prisma.jobListing.findMany({
    where,
    include: {
      matches: { orderBy: { computedAt: "desc" }, take: 1, select: { score: true, band: true } },
      applications: { select: { id: true, status: true }, take: 1 },
      source: { select: { id: true, kind: true, name: true } },
    },
    orderBy: { firstSeenAt: "desc" },
    skip: query.offset,
    take: query.limit,
  });
  const total = await prisma.jobListing.count({ where });

  return ok({ jobs, total, limit: query.limit, offset: query.offset });
});