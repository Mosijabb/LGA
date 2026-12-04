"use client";

// ---------------------------------------------------------------------------
// Discover jobs: run discovery, review results, assess and prepare
// ---------------------------------------------------------------------------
// Starts a real discovery run across every enabled, working job source, polls its
// progress and reports the outcome per source. Each job can be assessed against
// the Master CV, and jobs at or above the threshold can be prepared.
import { useState } from "react";
import Link from "next/link";
import { Header } from "@/components/layout/header";
import { Section } from "@/components/layout/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/feedback/empty-state";
import { Progress } from "@/components/ui/progress";
import { toast } from "@/lib/feedback/toast";
import { assessJob, prepareJob } from "@/features/job-discovery/job-actions";
import { Search, RefreshCw } from "lucide-react";

export interface DiscoverJobView {
  id: string;
  title: string;
  company: string;
  location: string | null;
  employmentType: string | null;
  salaryMin: string | null;
  salaryMax: string | null;
  currency: string | null;
  sourceUrl: string;
  firstSeenAt: string;
  status: string;
  sourceName: string | null;
  sourceKind: string | null;
  score: number | null;
  band: string | null;
  applicationId: string | null;
  applicationStatus: string | null;
}

interface RunProgress {
  processed: number;
  total: number;
  failed: number;
}

export function DiscoverClient({ initialJobs, initialTotal }: { initialJobs: DiscoverJobView[]; initialTotal: number }) {
  const [jobs, setJobs] = useState<DiscoverJobView[]>(initialJobs);
  const [total] = useState(initialTotal);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<RunProgress | null>(null);
  const [busyJobId, setBusyJobId] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);

  async function startDiscovery() {
    setRunning(true);
    setProgress(null);
    setSummary(null);
    try {
      const res = await fetch("/api/search/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message ?? "Failed to start discovery.");
      const runId: string = body.data.runId;
      const sourceCount: number = body.data.sourceCount ?? 0;
      if (sourceCount === 0) {
        toast.warning("No enabled job sources. Add and test one in Settings first.");
        setSummary("No enabled job sources are configured. Add and test a job source in Settings.");
        return;
      }

      const finished = await pollRun(runId, setProgress);
      if (!finished) {
        setSummary("Discovery is still running. Refresh this page in a moment to see new results.");
        toast.warning("Discovery is still running in the background.");
        return;
      }
      const failedSources = (finished.sourceResults?.sources ?? []).filter(
        (s: { status: string }) => s.status !== "ok"
      );
      const prepared = finished.sourceResults?.prepared ?? 0;
      const text = `Found ${finished.discovered}, ${finished.newListings} new, ${finished.matched} assessed, ${prepared} prepared as Ready to Apply.`;
      setSummary(
        failedSources.length > 0
          ? `${text} ${failedSources.length} source(s) did not respond successfully; see Settings.`
          : text
      );
      if (finished.status === "FAILED") toast.error("Discovery failed. Check your job sources in Settings.");
      else toast.success("Discovery complete.");
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to start discovery.");
    } finally {
      setRunning(false);
    }
  }

  async function refresh() {
    const res = await fetch("/api/jobs?limit=20", { headers: { "Content-Type": "application/json" } });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.data?.jobs) return;
    setJobs(body.data.jobs.map(toView));
  }

  async function handleAssess(job: DiscoverJobView) {
    setBusyJobId(job.id);
    const result = await assessJob(job.id);
    setBusyJobId(null);
    if (result.ok) {
      toast.success(result.message);
      await refresh();
    } else toast.error(result.message);
  }

  async function handlePrepare(job: DiscoverJobView) {
    setBusyJobId(job.id);
    const result = await prepareJob(job.id);
    setBusyJobId(null);
    if (result.ok) {
      toast.success(result.message);
      await refresh();
    } else toast.error(result.message);
  }

  return (
    <div className="space-y-6">
      <Header title="Discover Jobs" description="Search every enabled job source and assess the results against your Master CV." />

      <Section
        title="Discovery"
        description={`${total} job${total === 1 ? "" : "s"} discovered in this workspace.`}
        actions={
          <div className="flex items-center gap-2">
            <Button onClick={startDiscovery} loading={running} loadingText="Searching…">
              <Search className="size-4 mr-2" aria-hidden /> Start discovery
            </Button>
            <Button variant="outline" onClick={refresh} disabled={running}>
              <RefreshCw className="size-4 mr-2" aria-hidden /> Refresh
            </Button>
          </div>
        }
      >
        {progress && progress.total > 0 ? (
          <div className="flex items-center gap-4 py-2">
            <div className="flex-1">
              <Progress value={Math.round((progress.processed / progress.total) * 100)} aria-label="Discovery progress" />
            </div>
            <span className="text-xs text-muted-foreground">
              {progress.processed}/{progress.total} sources{progress.failed > 0 ? `, ${progress.failed} failed` : ""}
            </span>
          </div>
        ) : null}
        {summary ? <p className="text-sm text-muted-foreground">{summary}</p> : null}
      </Section>

      <Section title="Discovered jobs" description="Newest first. Assess a job to see its fit score and explanation.">
        {jobs.length === 0 ? (
          <EmptyState
            icon={<Search className="size-6" aria-hidden />}
            title="No jobs discovered yet"
            description="Configure and test a job source in Settings, then start discovery."
            action={
              <Button asChild variant="outline">
                <Link href="/settings">Open Settings</Link>
              </Button>
            }
          />
        ) : (
          <div className="rounded-md border border-border bg-surface overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-secondary text-left text-xs text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Source</th>
                  <th className="px-4 py-3 font-medium text-right">Fit</th>
                  <th className="px-4 py-3 font-medium">Application</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => {
                  const busy = busyJobId === job.id;
                  return (
                    <tr key={job.id} className="border-b border-border">
                      <td className="px-4 py-3">
                        <div className="font-medium">
                          <a href={job.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline-offset-4 hover:underline">
                            {job.title}
                          </a>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {job.company}{job.location ? ` · ${job.location}` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{job.sourceName ?? "—"}</td>
                      <td className="px-4 py-3 text-right font-semibold">
                        {job.score === null ? <span className="text-xs font-normal text-muted-foreground">Not assessed</span> : job.score}
                      </td>
                      <td className="px-4 py-3">
                        {job.applicationId ? (
                          <Link href={`/applications/${job.applicationId}`} className="text-sm">
                            <Badge variant={job.applicationStatus === "READY_TO_APPLY" ? "success" : "primary"}>
                              {(job.applicationStatus ?? "").replace(/_/g, " ")}
                            </Badge>
                          </Link>
                        ) : (
                          <span className="text-xs text-muted-foreground">None</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button size="sm" variant="outline" onClick={() => handleAssess(job)} disabled={busy} loading={busy}>
                            {job.score === null ? "Assess" : "Re-assess"}
                          </Button>
                          {job.applicationId === null && job.score !== null ? (
                            <Button size="sm" onClick={() => handlePrepare(job)} disabled={busy}>
                              Prepare
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}

/** Poll a discovery run until it finishes. Returns the final run or null if still running. */
async function pollRun(
  runId: string,
  onProgress: (p: RunProgress) => void
): Promise<{ status: string; discovered: number; newListings: number; matched: number; sourceResults: { sources?: Array<{ status: string }>; prepared?: number } | null } | null> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    await new Promise((r) => setTimeout(r, 2000));
    const res = await fetch(`/api/search/runs/${runId}`);
    if (!res.ok) continue;
    const body = await res.json().catch(() => null);
    const run = body?.data?.run;
    if (!run) continue;
    onProgress({ processed: run.processedItems ?? 0, total: run.totalItems ?? 0, failed: run.failedItems ?? 0 });
    if (run.status === "SUCCEEDED" || run.status === "FAILED") return run;
  }
  return null;
}

function toView(j: Record<string, unknown>): DiscoverJobView {
  const matches = (j.matches as Array<{ score: number; band: string }> | undefined) ?? [];
  const applications = (j.applications as Array<{ id: string; status: string }> | undefined) ?? [];
  const source = j.source as { name: string; kind: string } | null | undefined;
  return {
    id: String(j.id),
    title: String(j.title),
    company: String(j.company),
    location: (j.location as string | null) ?? null,
    employmentType: (j.employmentType as string | null) ?? null,
    salaryMin: j.salaryMin != null ? String(j.salaryMin) : null,
    salaryMax: j.salaryMax != null ? String(j.salaryMax) : null,
    currency: (j.currency as string | null) ?? null,
    sourceUrl: String(j.sourceUrl),
    firstSeenAt: String(j.firstSeenAt),
    status: String(j.status),
    sourceName: source?.name ?? null,
    sourceKind: source?.kind ?? null,
    score: matches[0]?.score ?? null,
    band: matches[0]?.band ?? null,
    applicationId: applications[0]?.id ?? null,
    applicationStatus: applications[0]?.status ?? null,
  };
}
