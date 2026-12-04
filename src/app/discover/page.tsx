import { headers } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { getOrCreateWorkspaceSettings, DEFAULT_MIN_FIT_SCORE } from "@/lib/db/repositories/workspace-settings";
import { AppLayout } from "@/components/layout";
import { DiscoverClient, type DiscoverJobView } from "./discover-client";

export const metadata = { title: "Discover Jobs" };
export const dynamic = "force-dynamic";

async function getDiscoverData(): Promise<{ jobs: DiscoverJobView[]; total: number; minFitScore: number }> {
  const ctx = await getWorkspaceContext(new Request("http://localhost", { headers: await headers() }));
  const workspaceId = ctx.workspaceId;

  // Rows, the total and the threshold are independent, so they load together.
  const [settings, rows, total] = await Promise.all([
    getOrCreateWorkspaceSettings(workspaceId),
    prisma.jobListing.findMany({
      where: { workspaceId },
      orderBy: { firstSeenAt: "desc" },
      take: 100,
      include: {
        matches: { orderBy: { computedAt: "desc" }, take: 1, select: { score: true, band: true } },
        source: { select: { id: true, kind: true, name: true } },
        applications: { select: { id: true, status: true }, take: 1 },
      },
    }),
    prisma.jobListing.count({ where: { workspaceId } }),
  ]);
  const minFitScore = settings.ok ? settings.data.minFitScore : DEFAULT_MIN_FIT_SCORE;

  const jobs: DiscoverJobView[] = rows.map((j) => ({
    id: j.id,
    title: j.title,
    company: j.company,
    location: j.location,
    employmentType: j.employmentType,
    salaryMin: j.salaryMin ? j.salaryMin.toString() : null,
    salaryMax: j.salaryMax ? j.salaryMax.toString() : null,
    currency: j.currency,
    sourceUrl: j.sourceUrl,
    firstSeenAt: j.firstSeenAt.toISOString(),
    status: j.status,
    sourceName: j.source?.name ?? null,
    sourceKind: j.source?.kind ?? null,
    score: j.matches[0]?.score ?? null,
    band: j.matches[0]?.band ?? null,
    applicationId: j.applications[0]?.id ?? null,
    applicationStatus: j.applications[0]?.status ?? null,
  }));
  return { jobs, total, minFitScore };
}

export default async function DiscoverRoute() {
  const data = await getDiscoverData();
  return (
    <AppLayout>
      <DiscoverClient initialJobs={data.jobs} initialTotal={data.total} minFitScore={data.minFitScore} />
    </AppLayout>
  );
}
