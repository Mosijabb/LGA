import { headers } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { AppLayout } from "@/components/layout";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Section } from "@/components/layout/section";

export const metadata = { title: "Dashboard" };

async function getDashboardData() {
  const ctx = await getWorkspaceContext(headers as unknown as Request);
  const workspaceId = ctx.workspaceId;

  const [jobCount, applicationCount, matchCount, recentJobs, applicationsByStatus, recentRuns] =
    await Promise.all([
      prisma.jobListing.count({ where: { workspaceId } }),
      prisma.application.count({ where: { workspaceId } }),
      prisma.matchAnalysis.count({ where: { workspaceId } }),
      prisma.jobListing.findMany({
        where: { workspaceId },
        orderBy: { firstSeenAt: "desc" },
        take: 5,
        select: { id: true, title: true, company: true, firstSeenAt: true },
      }),
      prisma.application.groupBy({
        by: ["status"],
        where: { workspaceId },
        _count: true,
      }),
      prisma.searchRun.findMany({
        where: { workspaceId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: { id: true, status: true, totalItems: true, matchedItems: true, createdAt: true },
      }),
    ]);

  return {
    jobCount,
    applicationCount,
    matchCount,
    recentJobs,
    applicationsByStatus,
    recentRuns,
  };
}

export default async function DashboardRoute() {
  const data = await getDashboardData();
  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-foreground">Dashboard</h1>
            <p className="text-sm text-muted-foreground">Your job search at a glance.</p>
          </div>
        </div>

        <Section title="Overview" description="Key metrics from your workspace.">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard title="Jobs Discovered" value={data.jobCount.toString()} key="jobs" />
            <StatCard title="Applications" value={data.applicationCount.toString()} key="apps" />
            <StatCard title="Match Analyses" value={data.matchCount.toString()} key="matches" />
            <StatCard title="Search Runs" value={data.recentRuns.length.toString()} key="runs" />
          </div>
        </Section>

        <Section title="Recent Discoveries" description="Most recently discovered jobs.">
          <div className="rounded-md border border-border bg-surface">
            <div className="overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-secondary text-left text-xs text-muted-foreground">
                    <th className="px-4 py-3 font-medium">Title</th>
                    <th className="px-4 py-3 font-medium">Company</th>
                    <th className="px-4 py-3 font-medium">First Seen</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentJobs.map((job) => (
                    <tr key={job.id} className="border-b border-border">
                      <td className="px-4 py-3">{job.title}</td>
                      <td className="px-4 py-3">{job.company}</td>
                      <td className="px-4 py-3">
                        {new Date(job.firstSeenAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                  {data.recentJobs.length === 0 && (
                    <tr>
                      <td colSpan={3} className="px-4 py-4 text-center text-muted-foreground text-sm">
                        No jobs discovered yet. Start a search to find opportunities.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </Section>
      </div>
    </AppLayout>
  );
}

function StatCard({ title, value, key }: { title: string; value: string; key: string }) {
  return (
    <Card>
      <CardBody className="px-4 py-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">{title}</p>
            <p className="text-2xl font-bold text-foreground">{value}</p>
          </div>
          <Badge variant="neutral" className="text-xs">
            {key}
          </Badge>
        </div>
      </CardBody>
    </Card>
  );
}
