import { headers } from "next/headers";
import Link from "next/link";
import { prisma } from "@/lib/db/prisma";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { getOrCreateWorkspaceSettings } from "@/lib/db/repositories/workspace-settings";
import { AppLayout } from "@/components/layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  const readyCount = data.countByStatus.get("READY_TO_APPLY") ?? 0;
  return (
    <AppLayout>
      <div className="space-y-5">
        <Header
          title="Overview"
          description="What is happening in your job search, and what needs you next."
          actions={
            <div className="flex items-center gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href="/applications">Applications</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/discover">Discover jobs</Link>
              </Button>
            </div>
          }
        />

        {!data.hasMasterCv ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-primary/25 bg-primary/5 px-4 py-3">
            <p className="text-sm text-foreground">
              Import your CV first. LGA builds your Master CV from it and scores every job against it.
            </p>
            <Button asChild size="sm">
              <Link href="/cv">Import CV</Link>
            </Button>
          </div>
        ) : null}

        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <MetricCell label="Jobs discovered" value={data.jobCount} accent="bg-primary" />
          <MetricCell label="Fit assessments" value={data.assessedCount} accent="bg-warning" />
          <MetricCell label="Ready to apply" value={readyCount} accent="bg-success" />
          <MetricCell label="Minimum fit" value={data.minFitScore} accent="bg-danger" />
        </dl>

        <section aria-label="Pipeline" className="space-y-2">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-foreground">Pipeline</h2>
            <span className="text-xs text-muted-foreground">
              {totalApplications} application{totalApplications === 1 ? "" : "s"} tracked
            </span>
          </div>
          <div className="flex h-1.5 overflow-hidden rounded-full bg-surface-secondary" aria-hidden>
            {APPLICATION_STATUSES.filter((s) => (data.countByStatus.get(s.id) ?? 0) > 0).map((s) => (
              <span
                key={s.id}
                className="h-full bg-primary/70"
                style={{ flexGrow: data.countByStatus.get(s.id) ?? 0 }}
              />
            ))}
          </div>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-xs sm:grid-cols-4 lg:grid-cols-8">
            {APPLICATION_STATUSES.map((s) => (
              <li key={s.id}>
                <Link
                  href={`/applications?stage=${s.id}`}
                  className="flex items-center justify-between rounded-sm py-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                >
                  <span className="truncate">{statusLabel(s.id)}</span>
                  <span className="font-medium tabular-nums text-foreground">{data.countByStatus.get(s.id) ?? 0}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <section aria-labelledby="ready-heading" className="space-y-2">
            <div className="flex items-baseline justify-between">
              <h2 id="ready-heading" className="text-sm font-semibold text-foreground">
                Ready to apply
              </h2>
              <Link href="/applications?stage=READY_TO_APPLY" className="text-xs text-primary hover:underline">
                View all
              </Link>
            </div>
            {data.readyToApply.length === 0 ? (
              <p className="rounded-md border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                Nothing is ready yet. Jobs scoring at or above {data.minFitScore} are prepared automatically.
              </p>
            ) : (
              <div className="overflow-hidden rounded-md border border-border bg-surface">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-muted-foreground">
                      <th scope="col" className="px-3 py-2 font-medium">Role</th>
                      <th scope="col" className="px-3 py-2 font-medium">Company</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Stage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.readyToApply.map((a) => (
                      <tr key={a.id} className="border-b border-border last:border-b-0 hover:bg-surface-secondary">
                        <td className="px-3 py-2">
                          <Link href={`/applications/${a.id}`} className="font-medium text-foreground hover:text-primary">
                            {a.job.title}
                          </Link>
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">{a.job.company}</td>
                        <td className="px-3 py-2 text-right">
                          <Badge variant="success">Ready</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section aria-labelledby="runs-heading" className="space-y-2">
            <div className="flex items-baseline justify-between">
              <h2 id="runs-heading" className="text-sm font-semibold text-foreground">
                Recent discovery runs
              </h2>
              <Link href="/job-sources" className="text-xs text-primary hover:underline">
                Job sources
              </Link>
            </div>
            {data.recentRuns.length === 0 ? (
              <p className="rounded-md border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                No discovery runs yet.
              </p>
            ) : (
              <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-surface">
                {data.recentRuns.map((run) => (
                  <li key={run.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span className="text-foreground">
                      {run.newListings} new <span className="text-muted-foreground">of {run.discovered} found</span>
                    </span>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {run.status.toLowerCase()} · {run.createdAt.toLocaleDateString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </AppLayout>
  );
}

function MetricCell({ label, value, accent }: { label: string; value: number; accent: string }) {
  return (
    <div className="relative overflow-hidden rounded-lg border border-border bg-surface px-4 py-4 shadow-card">
      <span aria-hidden className={`absolute inset-x-0 top-0 h-1 ${accent}`} />
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{value}</dd>
    </div>
  );
}
