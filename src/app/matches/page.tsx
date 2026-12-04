import { headers } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { getOrCreateWorkspaceSettings } from "@/lib/db/repositories/workspace-settings";
import { AppLayout } from "@/components/layout";
import { MatchesClient, type MatchRowView } from "./matches-client";

export const metadata = { title: "Fit Assessments" };
export const dynamic = "force-dynamic";

async function getMatchesData(): Promise<{ rows: MatchRowView[]; minFitScore: number }> {
  const ctx = await getWorkspaceContext(new Request("http://localhost", { headers: await headers() }));
  const workspaceId = ctx.workspaceId;

  const [matches, settings, applications] = await Promise.all([
    prisma.matchAnalysis.findMany({
      where: { workspaceId },
      orderBy: { score: "desc" },
      take: 200,
      include: {
        job: { select: { id: true, title: true, company: true, location: true, sourceUrl: true } },
      },
    }),
    getOrCreateWorkspaceSettings(workspaceId),
    prisma.application.findMany({
      where: { workspaceId },
      select: { id: true, jobId: true, status: true },
    }),
  ]);

  const appByJob = new Map(applications.map((a) => [a.jobId, a]));
  const minFitScore = settings.ok ? settings.data.minFitScore : 60;

  const rows: MatchRowView[] = matches.map((m) => {
    const app = appByJob.get(m.jobId);
    return {
      id: m.id,
      jobId: m.jobId,
      jobTitle: m.job.title,
      jobCompany: m.job.company,
      jobLocation: m.job.location,
      sourceUrl: m.job.sourceUrl,
      score: m.score,
      band: m.band,
      matched: asStringArray(m.matchedJson),
      missing: asStringArray(m.missingJson),
      concerns: asStringArray(m.concernsJson),
      reasons: asStringArray(m.reasonsJson),
      applicationId: app?.id ?? null,
      applicationStatus: app?.status ?? null,
      computedAt: m.computedAt.toISOString(),
    };
  });

  return { rows, minFitScore };
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === "string");
  if (value && typeof value === "object") {
    const first = Object.values(value as Record<string, unknown>).find(Array.isArray);
    if (Array.isArray(first)) return first.filter((v): v is string => typeof v === "string");
  }
  return [];
}

export default async function MatchesRoute() {
  const data = await getMatchesData();
  return (
    <AppLayout>
      <MatchesClient initialRows={data.rows} minFitScore={data.minFitScore} />
    </AppLayout>
  );
}
