import { headers } from "next/headers";
import Link from "next/link";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { AppLayout } from "@/components/layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { APPLICATION_STATUSES, statusLabel } from "@/app/applications/status";
import { DAY_MS, DEADLINE_WINDOW_DAYS, WEEKS, loadOverviewData } from "./overview-data";

export const metadata = { title: "Overview" };
export const dynamic = "force-dynamic";

export default async function DashboardRoute() {
  const now = new Date();
  const ctx = await getWorkspaceContext(new Request("http://localhost", { headers: await headers() }));
  const data = await loadOverviewData(ctx.workspaceId, now);
  const greeting = now.getHours() < 12 ? "Good morning" : now.getHours() < 18 ? "Good afternoon" : "Good evening";
  const maxWeekly = Math.max(...data.weekly, 1);
  const maxStage = Math.max(...APPLICATION_STATUSES.map((s) => data.countByStatus.get(s.id) ?? 0), 1);

  return (
    <AppLayout currentLabel="Overview">
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{greeting}</h1>
            <p className="text-sm text-muted-foreground">
              {data.bestMatches.length} untracked match{data.bestMatches.length === 1 ? "" : "es"} and {data.readyCount}{" "}
              application{data.readyCount === 1 ? "" : "s"} ready to apply.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/applications">Applications</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/discover">Review new matches</Link>
            </Button>
          </div>
        </div>

        {!data.hasMasterCv ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/25 bg-primary/5 px-4 py-3">
            <p className="text-sm text-foreground">
              Import your CV first. LGA builds your Master CV from it and scores every job against it.
            </p>
            <Button asChild size="sm">
              <Link href="/cv">Import CV</Link>
            </Button>
          </div>
        ) : null}

        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="Jobs discovered" value={data.jobCount} hint={`${data.assessedCount} assessed`} />
          <Kpi label="Ready to apply" value={data.readyCount} hint="Queued for applying" />
          <Kpi label="Active applications" value={data.activeApplications} hint="Open stages" />
          <Kpi label="Average fit" value={data.averageFit ?? "—"} hint={`Threshold ${data.minFitScore}+`} />
        </dl>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <Card title="Best matches to review" meta="Sorted by fit score">
            {data.bestMatches.length === 0 ? (
              <Empty>No untracked matches yet. Assess jobs in Discover to see them here.</Empty>
            ) : (
              <ul>
                {data.bestMatches.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 border-t border-border px-4 py-2.5 first:border-t-0">
                    <Avatar name={m.job.company} />
                    <div className="min-w-0 flex-1">
                      <Link href="/discover" className="block truncate text-sm font-medium text-foreground hover:text-primary">
                        {m.job.title}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">
                        {m.job.company}
                        {m.job.location ? ` · ${m.job.location}` : ""}
                      </p>
                    </div>
                    <Badge variant={fitTone(m.score)}>Fit {m.score}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Deadlines" meta={`Next ${DEADLINE_WINDOW_DAYS} days`}>
            {data.deadlines.length === 0 ? (
              <Empty>No follow-ups due in the next {DEADLINE_WINDOW_DAYS} days.</Empty>
            ) : (
              <ul>
                {data.deadlines.map((f) => {
                  const days = Math.ceil((f.dueAt.getTime() - now.getTime()) / DAY_MS);
                  return (
                    <li key={f.id} className="flex items-center gap-3 border-t border-border px-4 py-2.5 first:border-t-0">
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/applications/${f.application.id}`}
                          className="block truncate text-sm font-medium text-foreground hover:text-primary"
                        >
                          {f.application.job.company}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">{f.kind}</p>
                      </div>
                      <Badge variant={days <= 14 ? "danger" : "neutral"}>{relativeDay(days)}</Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <Card title="Applications per week" meta={`Last ${WEEKS} weeks`}>
            <div className="px-4 pb-4">
              <div
                className="flex h-40 items-end gap-2"
                role="img"
                aria-label={`Applications per week, oldest to newest: ${data.weekly.join(", ")}`}
              >
                {data.weekly.map((count, i) => (
                  <div key={data.weekLabels[i]} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1.5">
                    <span className="text-center text-xs font-medium tabular-nums text-foreground">{count}</span>
                    <span
                      className={`w-full rounded-md ${i === WEEKS - 1 ? "bg-primary" : "bg-primary/25"}`}
                      style={{ height: `${Math.max(4, (count / maxWeekly) * 100)}%` }}
                      aria-hidden
                    />
                  </div>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                {data.weekLabels.map((label) => (
                  <span key={label} className="flex-1 truncate text-center text-[11px] text-muted-foreground">
                    {label}
                  </span>
                ))}
              </div>
            </div>
          </Card>

          <Card title="Pipeline" meta="Current stage">
            <ul className="space-y-2.5 px-4 pb-4">
              {APPLICATION_STATUSES.map((s) => {
                const count = data.countByStatus.get(s.id) ?? 0;
                return (
                  <li key={s.id} className="grid grid-cols-[7.5rem_minmax(0,1fr)_2rem] items-center gap-3 text-sm">
                    <Link
                      href={`/applications?stage=${s.id}`}
                      className="truncate text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                    >
                      {statusLabel(s.id)}
                    </Link>
                    <div className="h-2 overflow-hidden rounded-full bg-surface-secondary" aria-hidden>
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${(count / maxStage) * 100}%` }} />
                    </div>
                    <span className="text-right font-semibold tabular-nums text-foreground">{count}</span>
                  </li>
                );
              })}
            </ul>

            <div className="border-t border-border px-4 py-3">
              <h2 className="text-sm font-semibold text-foreground">Recent activity</h2>
            </div>
            {data.activity.length === 0 ? (
              <Empty>No activity yet.</Empty>
            ) : (
              <ul className="px-4 pb-4">
                {data.activity.map((e) => (
                  <li key={e.id} className="flex gap-3 py-2 text-sm">
                    <span aria-hidden className="mt-2 size-2 shrink-0 rounded-full bg-primary" />
                    <div className="min-w-0">
                      <p className="truncate text-foreground">
                        {e.application.job.title} moved to {statusLabel(e.toStatus)}
                      </p>
                      <time className="text-xs text-muted-foreground" dateTime={e.createdAt.toISOString()}>
                        {e.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      </time>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </AppLayout>
  );
}

function relativeDay(days: number): string {
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

function fitTone(score: number): "success" | "primary" | "warning" {
  if (score >= 85) return "success";
  if (score >= 70) return "primary";
  return "warning";
}

function Kpi({ label, value, hint }: { label: string; value: number | string; hint: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-4 shadow-card">
      <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
      <dd className="text-3xl font-semibold tabular-nums tracking-tight text-foreground">{value}</dd>
      <span className="text-xs text-muted-foreground">{hint}</span>
    </div>
  );
}

function Card({ title, meta, children }: { title: string; meta?: string; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
      <header className="flex items-center gap-2 px-4 pb-3 pt-3.5">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {meta ? <span className="ml-auto text-xs text-muted-foreground">{meta}</span> : null}
      </header>
      {children}
    </section>
  );
}

function Avatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-xs font-semibold text-primary"
    >
      {name.trim().slice(0, 2).toUpperCase()}
    </span>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="border-t border-border px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>;
}
