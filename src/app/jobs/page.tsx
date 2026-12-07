import { headers } from "next/headers";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { prisma } from "@/lib/db/prisma";
import { getOrCreateWorkspaceSettings } from "@/lib/db/repositories/workspace-settings";
import { AppLayout } from "@/components/layout";
import { JobsClient } from "./jobs-client";

export const dynamic = "force-dynamic";

export default async function JobsRoute({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const initialQuery = typeof params.q === "string" ? params.q : "";
  const ctx = await getWorkspaceContext(new Request("http://localhost", { headers: await headers() }));
  const settings = await getOrCreateWorkspaceSettings(ctx.workspaceId);
  const minFitScore = settings.ok ? settings.data.minFitScore : 60;

  // Get sources for filter dropdown
  const sources = await prisma.jobSource.findMany({
    where: { workspaceId: ctx.workspaceId, enabled: true },
    select: { id: true, name: true, kind: true },
    orderBy: { name: "asc" },
  });

  // Get unique employment types and locations for filter dropdowns
  const [employmentTypes, locations] = await Promise.all([
    prisma.jobListing.findMany({
      where: { workspaceId: ctx.workspaceId },
      select: { employmentType: true },
      distinct: ["employmentType"],
    }),
    prisma.jobListing.findMany({
      where: { workspaceId: ctx.workspaceId },
      select: { location: true },
      distinct: ["location"],
    }),
  ]);

  return (
    <AppLayout currentLabel="Jobs">
      <JobsClient
        // Remount when the global search changes the query, so the filter resets to it.
        key={initialQuery}
        initialQuery={initialQuery}
        minFitScore={minFitScore}
        sources={sources}
        employmentTypes={employmentTypes.map((j) => j.employmentType).filter(Boolean) as string[]}
        locations={locations.map((j) => j.location).filter(Boolean) as string[]}
      />
    </AppLayout>
  );
}