import { prisma } from "@/lib/db/prisma";
import { getPageWorkspaceContext } from "@/lib/workspace/page-context";
import { getOrCreateWorkspaceSettings, DEFAULT_MIN_FIT_SCORE } from "@/lib/db/repositories/workspace-settings";
import { DiscoverClient, type DiscoverJobView } from "./discover-client";

export const metadata = { title: "Discover Jobs" };
export const dynamic = "force-dynamic";

async function getDiscoverData(): Promise<{
  jobs: DiscoverJobView[];
  total: number;
  minFitScore: number;
  activeRunId: string | null;
  defaultKeywords: string;
  defaultLocations: string;
  defaultRemote: "ANY" | "REMOTE";
  defaultEmploymentTypes: string[];
}> {
  const ctx = await getPageWorkspaceContext("/discover");
  const workspaceId = ctx.workspaceId;

  // Rows, the total, the threshold, the saved search preferences and any
  // in-progress run load together.
  const [settings, rows, total, activeRun] = await Promise.all([
    getOrCreateWorkspaceSettings(workspaceId),
    prisma.jobListing.findMany({
      where: { workspaceId },
      orderBy: { firstSeenAt: "desc" },
      take: 100,
      // Only the rendered columns; `include` would also load `rawPayload` per row.
      select: {
        id: true,
        title: true,
        company: true,
        location: true,
        employmentType: true,
        salaryMin: true,
        salaryMax: true,
        currency: true,
        sourceUrl: true,
        firstSeenAt: true,
        status: true,
        matches: { orderBy: { computedAt: "desc" }, take: 1, select: { score: true, band: true } },
        source: { select: { id: true, kind: true, name: true } },
        applications: { select: { id: true, status: true }, take: 1 },
      },
    }),
    prisma.jobListing.count({ where: { workspaceId } }),
    // A run that is still QUEUED/RUNNING is resumed by the client on load, so
    // leaving the page does not lose sight of it.
    prisma.searchRun.findFirst({
      where: { workspaceId, status: { in: ["QUEUED", "RUNNING"] } },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    }),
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
  const settingsData = settings.ok ? settings.data : null;

  // Prefill the ad-hoc search box with the workspace's saved preferences so the
  // user's configured keywords/locations/remote are applied instead of being
  // ignored. These are only defaults; the user can override them per run.
  return {
    jobs,
    total,
    minFitScore,
    activeRunId: activeRun?.id ?? null,
    defaultKeywords: (settingsData?.keywords ?? []).join(", "),
    defaultLocations: (settingsData?.locations ?? []).join(", "),
    // Discovery can only ask sources for remote jobs; a Hybrid/On-site
    // preference is applied by matching (fit score), not by the source query.
    defaultRemote: settingsData?.remotePreference === "REMOTE" ? "REMOTE" : "ANY",
    defaultEmploymentTypes: settingsData?.employmentTypes ?? [],
  };
}

export default async function DiscoverRoute() {
  const data = await getDiscoverData();
  return (
    <DiscoverClient
      initialJobs={data.jobs}
      initialTotal={data.total}
      minFitScore={data.minFitScore}
      activeRunId={data.activeRunId}
      defaultKeywords={data.defaultKeywords}
      defaultLocations={data.defaultLocations}
      defaultRemote={data.defaultRemote}
      defaultEmploymentTypes={data.defaultEmploymentTypes}
    />
  );
}
