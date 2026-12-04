import { headers } from "next/headers";
import Link from "next/link";
import { prisma } from "@/lib/db/prisma";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { getOrCreateWorkspaceSettings } from "@/lib/db/repositories/workspace-settings";
import { AppLayout } from "@/components/layout";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/layout/section";
import { Header } from "@/components/layout/header";
import { APPLICATION_STATUSES, statusLabel } from "@/app/applications/status";

export const metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

async function getDashboardData() {
  const ctx = await getWorkspaceContext(new Request("http://localhost", { headers: await headers() }));
  const workspaceId = ctx.workspaceId;

  const [settings, masterCv, jobCount, assessedCount, groups, readyToApply, recentRuns] = await Promise.all([
    getOrCreateWorkspaceSettings(workspaceId),
    prisma.masterCv.findFirst({ where: { workspaceId, isCurrent: true }, select: { id: true, completeness: true } }),
    prisma.jobListing.count({ where: { workspaceId } }),
    prisma.matchAnalysis.count({ where: { workspaceId } }),
    prisma.application.groupBy({ by: ["status"], where: { workspaceId }, _count: { _all: true } }),
    prisma.application.findMany({
      where: { workspaceId, status: "READY_TO_APPLY" },
      orderBy: { updatedAt: "desc" },
      take: 5,
      include: { job: { select: { title: true, company: true } } },
    }),
    prisma.searchRun.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, status: true, discovered: true, newListings: true, createdAt: true },
    }),
  ]);

  const countByStatus = new Map(groups.map((g) => [g.status as string, g._count._all]));
  return {
    minFitScore: settings.ok ? settings.data.minFitScore : 60,
    hasMasterCv: Boolean(masterCv),
    masterCompleteness: masterCv?.completeness ?? 0,
    jobCount,
    assessedCount,
    countByStatus,
    readyToApply,
    recentRuns,
  };
}

export default async function DashboardRoute() {
  const data = await getDashboardData();
  const totalApplications = [...data.countByStatus.values()].reduce((a, b) => a + b, 0);
  return (
    <AppLayout>
      <div className="space-y-6">
        <Header
          title="Overview"
          description="What is happening in your job search, and what needs you next."
          actions={
            <div className="flex items-center gap-2">
              <Button asChild variant="outline">
                <Link href="/applications">Applications</Link>
              </Button>
              <Button asChild>
                <Link href="/discover">Discover jobs</Link>
              </Button>
            </div>
          }
        />

        {!data.hasMasterCv ? (
          <Card>
            <CardBody className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                Start by importing your CV. LGA builds your Master CV from it and uses it to score every job.
              </p>
              <Button asChild>
                <Link href="/cv">Import CV</Link>
              </Button>
            </CardBody>
          </Card>
        ) : null}

        <dl className="grid grid-cols-2 divide-x divide-y divide-border overflow-hidden rounded-md border border-border bg-surface sm:grid-cols-4 sm:divide-y-0">
          <MetricCell label="Jobs discovered" value={data.jobCount} />
          <MetricCell label="Fit assessments" value={data.assessedCount} />
          <MetricCell label="Ready to apply" value={data.countByStatus.get("READY_TO_APPLY") ?? 0} />
          <MetricCell label="Minimum fit" value={data.minFitScore} />
        </dl>

        <Section title="Pipeline" description={`${totalApplications} application${totalApplications === 1 ? "" : "s"} tracked.`}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {APPLICATION_STATUSES.map((s) => (
              <Link key={s.id} href="/applications" className="block">
                <Card className="h-full transition-colors hover:bg-surface-secondary/50">
                  <CardBody className="px-4 py-3">
                    <p className="text-xs text-muted-foreground">{statusLabel(s.id)}</p>
                    <p className="text-2xl font-bold text-foreground">{data.countByStatus.get(s.id) ?? 0}</p>
                  </CardBody>
                </Card>
              </Link>
            ))}
          </div>
        </Section>

        <Section title="Ready to apply" description="Prepared applications awaiting your review and submission.">
          {data.readyToApply.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nothing is ready yet. Jobs scoring at or above {data.minFitScore} are prepared automatically.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border bg-surface">
              {data.readyToApply.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div>
                    <Link href={`/applications/${a.id}`} className="font-medium text-primary underline-offset-4 hover:underline">
                      {a.job.title}
                    </Link>
                    <p className="text-xs text-muted-foreground">{a.job.company}</p>
                  </div>
                  <Badge variant="success">Ready to Apply</Badge>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Recent discovery runs" description="Latest searches across your job sources.">
          {data.recentRuns.length === 0 ? (
            <p className="text-sm text-muted-foreground">No discovery runs yet.</p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border bg-surface">
              {data.recentRuns.map((run) => (
                <li key={run.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                  <span>
                    {run.newListings} new of {run.discovered} found
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {run.status} · {run.createdAt.toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </AppLayout>
  );
}

function MetricCell({ label, value }: { label: string; value: number }) {
  return (
    <div className="px-4 py-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums text-foreground">{value}</dd>
    </div>
  );
}
