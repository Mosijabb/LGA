import { headers } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { AppLayout } from "@/components/layout";
import { MatchesClient } from "./matches-client";

export const metadata = { title: "My Matches" };
export const dynamic = "force-dynamic";

async function getMatchesData() {
  const ctx = await getWorkspaceContext(headers as unknown as Request);
  const workspaceId = ctx.workspaceId;

  const [matches, jobs] = await Promise.all([
    prisma.matchAnalysis.findMany({
      where: { workspaceId },
      orderBy: { score: "desc" },
      take: 50,
      include: {
        job: {
          select: { id: true, title: true, company: true, location: true },
        },
      },
    }),
    prisma.jobListing.findMany({
      where: { workspaceId },
      take: 50,
      select: { id: true, title: true, company: true },
    }),
  ]);

  return { matches, jobs };
}

export default async function MatchesRoute() {
  const data = await getMatchesData();
  return (
    <AppLayout>
      <MatchesClient initialMatches={data.matches} initialJobs={data.jobs} />
    </AppLayout>
  );
}