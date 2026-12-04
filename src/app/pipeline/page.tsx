import { headers } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { getOrCreateWorkspaceSettings } from "@/lib/db/repositories/workspace-settings";
import { AppLayout } from "@/components/layout";
import { PipelineClient, type PipelineRowView } from "./pipeline-client";

export const metadata = { title: "Application Pipeline" };
export const dynamic = "force-dynamic";

async function getPipelineData(): Promise<{ applications: PipelineRowView[]; minFitScore: number }> {
  const ctx = await getWorkspaceContext(new Request("http://localhost", { headers: await headers() }));
  const workspaceId = ctx.workspaceId;

  const [settings, applications] = await Promise.all([
    getOrCreateWorkspaceSettings(workspaceId),
    prisma.application.findMany({
      where: { workspaceId },
      orderBy: { updatedAt: "desc" },
      take: 200,
      include: {
        job: {
          select: {
            id: true,
            title: true,
            company: true,
            location: true,
            matches: { where: { workspaceId }, select: { score: true }, take: 1 },
          },
        },
        documents: { select: { kind: true } },
      },
    }),
  ]);

  return {
    minFitScore: settings.ok ? settings.data.minFitScore : 60,
    applications: applications.map((a) => ({
      id: a.id,
      status: a.status,
      jobId: a.jobId,
      jobTitle: a.job.title,
      jobCompany: a.job.company,
      jobLocation: a.job.location,
      fitScore: a.job.matches[0]?.score ?? null,
      documentKinds: [...new Set(a.documents.map((d) => d.kind))],
      updatedAt: a.updatedAt.toISOString(),
    })),
  };
}

export default async function PipelineRoute() {
  const { applications, minFitScore } = await getPipelineData();
  return (
    <AppLayout>
      <PipelineClient initialApplications={applications} minFitScore={minFitScore} />
    </AppLayout>
  );
}