import { headers } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { AppLayout } from "@/components/layout";
import { ApplicationsClient } from "./applications-client";

export const metadata = { title: "Applications" };
export const dynamic = "force-dynamic";

async function getApplicationsData() {
  const ctx = await getWorkspaceContext(headers as unknown as Request);
  const workspaceId = ctx.workspaceId;

  const [applications] = await Promise.all([
    prisma.application.findMany({
      where: { workspaceId },
      orderBy: { updatedAt: "desc" },
      take: 100,
      include: {
        job: {
          select: { id: true, title: true, company: true },
        },
      },
    }),
  ]);

  return { applications };
}

export default async function ApplicationsRoute() {
  const data = await getApplicationsData();
  return (
    <AppLayout>
      <ApplicationsClient initialApplications={data.applications} />
    </AppLayout>
  );
}