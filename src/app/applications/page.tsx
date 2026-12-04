import { headers } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { getOrCreateWorkspaceSettings } from "@/lib/db/repositories/workspace-settings";
import { AppLayout } from "@/components/layout";
import { ApplicationsClient, type ApplicationRowView } from "./applications-client";

export const metadata = { title: "Applications" };
export const dynamic = "force-dynamic";

async function getApplicationsData(): Promise<{ applications: ApplicationRowView[]; minFitScore: number }> {
  const ctx = await getWorkspaceContext(new Request("http://localhost", { headers: await headers() }));
  const workspaceId = ctx.workspaceId;

  // Settings and applications load together. The fit score is read through the job
  // relation in the same query, so the page needs one application round trip
  // instead of a second dependent query for assessments.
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

export default async function ApplicationsRoute() {
  const { applications, minFitScore } = await getApplicationsData();
  return (
    <AppLayout>
      <ApplicationsClient initialApplications={applications} minFitScore={minFitScore} />
    </AppLayout>
  );
}
