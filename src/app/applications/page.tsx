import { headers } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { AppLayout } from "@/components/layout";
import { ApplicationsClient, type ApplicationRowView } from "./applications-client";

export const metadata = { title: "Applications" };
export const dynamic = "force-dynamic";

async function getApplicationsData(): Promise<ApplicationRowView[]> {
  const ctx = await getWorkspaceContext(new Request("http://localhost", { headers: await headers() }));
  const workspaceId = ctx.workspaceId;

  const applications = await prisma.application.findMany({
    where: { workspaceId },
    orderBy: { updatedAt: "desc" },
    take: 200,
    include: {
      job: { select: { id: true, title: true, company: true, location: true } },
      documents: { select: { kind: true } },
    },
  });

  const assessments = await prisma.matchAnalysis.findMany({
    where: { workspaceId, jobId: { in: applications.map((a) => a.jobId) } },
    select: { jobId: true, score: true },
  });
  const scoreByJob = new Map(assessments.map((a) => [a.jobId, a.score]));

  return applications.map((a) => ({
    id: a.id,
    status: a.status,
    jobId: a.jobId,
    jobTitle: a.job.title,
    jobCompany: a.job.company,
    jobLocation: a.job.location,
    fitScore: scoreByJob.get(a.jobId) ?? null,
    documentKinds: [...new Set(a.documents.map((d) => d.kind))],
    updatedAt: a.updatedAt.toISOString(),
  }));
}

export default async function ApplicationsRoute() {
  const applications = await getApplicationsData();
  return (
    <AppLayout>
      <ApplicationsClient initialApplications={applications} />
    </AppLayout>
  );
}
