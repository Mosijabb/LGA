import { headers } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { AppLayout } from "@/components/layout";
import { DiscoverClient } from "./discover-client";

export const metadata = { title: "Discover Jobs" };
export const dynamic = "force-dynamic";

async function getDiscoverData() {
  const ctx = await getWorkspaceContext(headers as unknown as Request);
  const workspaceId = ctx.workspaceId;

  const [jobs] = await Promise.all([
    prisma.jobListing.findMany({
      where: { workspaceId },
      orderBy: { firstSeenAt: "desc" },
      take: 50,
      include: {
        matches: { orderBy: { score: "desc" }, take: 1 },
        source: { select: { id: true, kind: true, name: true } },
      },
    }),
  ]);

  return { jobs };
}

export default async function DiscoverRoute() {
  const data = await getDiscoverData();
  return (
    <AppLayout>
      <DiscoverClient initialJobs={data.jobs} />
    </AppLayout>
  );
}