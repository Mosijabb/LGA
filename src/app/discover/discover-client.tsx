"use client";

// ---------------------------------------------------------------------------
// Discover jobs: run discovery, review results, assess and prepare
// ---------------------------------------------------------------------------
// Starts a real discovery run across every enabled, working job source, polls its
// progress and reports the outcome per source. Each job can be assessed against
// the Master CV, and jobs at or above the threshold can be prepared.
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Header } from "@/components/layout/header";
import { Section } from "@/components/layout/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/feedback/empty-state";
import { Input } from "@/components/ui/input";
import { FitMeter } from "@/components/ui/fit-meter";
import { toast } from "@/lib/feedback/toast";
import { cn } from "@/lib/utils";
import { assessJob, prepareJob } from "@/features/job-discovery/job-actions";
import { Search, RefreshCw } from "lucide-react";

// The side panel is only needed once a row is selected, so it is split out of the
// route's first-load bundle and loaded on demand.
const JobDetailPanel = dynamic(
  () => import("@/features/job-discovery/JobDetailPanel").then((m) => m.JobDetailPanel),
  { ssr: false, loading: () => null }
);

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

interface SourceStatus {
  sourceId: string;
  providerType: string;
  status: string;
  message?: string;
  fetched: number;
  new: number;
  duplicates: number;
}

/** The subset of a discovery run the live status panel reads. */
interface RunRecord {
  status: string;
  discovered?: number;
  matched?: number;
  sourceResults?: unknown;
}

export interface DiscoverClientProps {
  initialJobs: DiscoverJobView[];
  initialTotal: number;
  minFitScore: number;
  /** A QUEUED/RUNNING run to resume polling (so leaving the page keeps tracking). */
  activeRunId?: string | null;
  /** Saved search preferences, prefilled into the ad-hoc search box. */
  defaultKeywords?: string;
  defaultLocations?: string;
  defaultRemote?: "ANY" | "REMOTE" | "HYBRID" | "ON_SITE";
  defaultEmploymentTypes?: string[];
}

export function DiscoverClient({
  initialJobs,
  initialTotal,
  minFitScore,
  activeRunId = null,
  defaultKeywords = "",
  defaultLocations = "",
  defaultRemote = "ANY",
  defaultEmploymentTypes = [],
}: DiscoverClientProps) {
  const [jobs, setJobs] = useState<DiscoverJobView[]>(initialJobs);
  const [total, setTotal] = useState(initialTotal);
  const [loadingMore, setLoadingMore] = useState(false);
  const [starting, setStarting] = useState(false);
  const [running, setRunning] = useState(false);
  const [runStatus, setRunStatus] = useState<string | null>(null);
  const [sources, setSources] = useState<SourceStatus[]>([]);
  const [busyJobId, setBusyJobId] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [assessment, setAssessment] = useState<"ALL" | "ASSESSED" | "UNASSESSED" | "ABOVE">("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Search terms for the next discovery run (ad-hoc; not a saved profile).
  const [searchTerm, setSearchTerm] = useState(defaultKeywords);
  const [locationTerm, setLocationTerm] = useState(defaultLocations);
  const [remote, setRemote] = useState<"ANY" | "REMOTE" | "HYBRID" | "ON_SITE">(defaultRemote);
  const [employmentTypes, setEmploymentTypes] = useState<string[]>(defaultEmploymentTypes);
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const polling = useRef(false);

  // Filter the loaded page in place. Pure client-side filtering keeps the list fast.
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return jobs.filter((job) => {
      if (assessment === "ASSESSED" && job.score === null) return false;
      if (assessment === "UNASSESSED" && job.score !== null) return false;
      if (assessment === "ABOVE" && (job.score === null || job.score < minFitScore)) return false;
      if (term) {
        const haystack = `${job.title} ${job.company} ${job.location ?? ""} ${job.sourceName ?? ""}`.toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      return true;
    });
  }, [jobs, query, assessment, minFitScore]);

  const selected = jobs.find((job) => job.id === selectedId) ?? null;

  async function startDiscovery() {
    setStarting(true);
    setSummary(null);
    setSources([]);
    setRunStatus(null);
    try {
      const keywords = searchTerm
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean);
      const locations = locationTerm
        .split(",")
        .map((l) => l.trim())
        .filter(Boolean);
      const res = await fetch("/api/search/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: searchTerm.trim() || undefined,
          keywords: keywords.length ? keywords : undefined,
          locations: locations.length ? locations : undefined,
          remote,
          employmentTypes: employmentTypes.length ? employmentTypes : undefined,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message ?? "Failed to start discovery.");
      const id: string = body.data.runId;
      const sourceCount: number = body.data.sourceCount ?? 0;
      if (sourceCount === 0) {
        toast.warning("No enabled job sources. Add and test one in Settings first.");
        setSummary("No enabled job sources are configured. Add and test a job source in Settings.");
        return;
      }
      // Return control immediately: the run executes in the background and is
      // polled live. The user can leave the page; the run keeps going.
      setSummary(`Discovery started for ${sourceCount} source(s). You can leave this page — it keeps running.`);
      void pollLoop(id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to start discovery.");
    } finally {
      setStarting(false);
    }
  }

  /** Poll a run every 2s, updating per-source live status until it finishes. */
  async function pollLoop(id: string) {
    if (polling.current) return;
    polling.current = true;
    setRunning(true);
    try {
      for (;;) {
        if (!polling.current) break;
        const res = await fetch(`/api/search/runs/${id}`);
        const body = res.ok ? await res.json().catch(() => null) : null;
        const run = body?.data?.run as RunRecord | undefined;
        if (run) {
          setRunStatus(run.status);
          setSources(asSources(run.sourceResults));
          if (run.status === "SUCCEEDED" || run.status === "FAILED" || run.status === "CANCELLED") {
            setSummary(summarizeRun(run));
            if (run.status === "FAILED") toast.error("Discovery failed. Check your job sources in Settings.");
            else toast.success("Discovery complete.");
            await refresh();
            break;
          }
        }
        await new Promise<void>((resolve) => {
          pollTimer.current = setTimeout(resolve, 2000);
        });
      }
    } finally {
      polling.current = false;
      setRunning(false);
    }
  }

  function stopPolling() {
    polling.current = false;
    if (pollTimer.current) {
      clearTimeout(pollTimer.current);
      pollTimer.current = null;
    }
  }

  // Resume tracking an in-progress run when the page is (re)opened.
  useEffect(() => {
    if (activeRunId) void pollLoop(activeRunId);
    return () => stopPolling();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRunId]);

  async function refresh() {
    const res = await fetch("/api/jobs?limit=100", { headers: { "Content-Type": "application/json" } });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.data?.jobs) return;
    setJobs(body.data.jobs.map(toView));
    if (typeof body.data.total === "number") setTotal(body.data.total);
  }

  /** Append the next page of discovered jobs (the list is capped at 100 per page). */
  async function loadMore() {
    setLoadingMore(true);
    try {
      const res = await fetch(`/api/jobs?limit=100&offset=${jobs.length}`, {
        headers: { "Content-Type": "application/json" },
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.data?.jobs) return;
      const next = (body.data.jobs as Record<string, unknown>[]).map(toView);
      setJobs((prev) => {
        const seen = new Set(prev.map((j) => j.id));
        return [...prev, ...next.filter((j) => !seen.has(j.id))];
      });
      if (typeof body.data.total === "number") setTotal(body.data.total);
    } finally {
      setLoadingMore(false);
    }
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
        description={`${total} job${total === 1 ? "" : "s"} discovered in this workspace. Enter search terms, then start discovery.`}
      >
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[16rem] flex-1 space-y-2">
            <label htmlFor="discover-keywords" className="text-sm font-medium text-foreground">
              Keywords
            </label>
            <Input
              id="discover-keywords"
              placeholder="e.g. python, data engineer, research"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !running) void startDiscovery();
              }}
              className="h-9"
            />
          </div>
          <div className="min-w-[12rem] space-y-2">
            <label htmlFor="discover-locations" className="text-sm font-medium text-foreground">
              Location
            </label>
            <Input
              id="discover-locations"
              placeholder="e.g. Remote, Stockholm"
              value={locationTerm}
              onChange={(e) => setLocationTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !running) void startDiscovery();
              }}
              className="h-9"
            />
          </div>
          <div className="min-w-[12rem] space-y-2">
            <label htmlFor="discover-remote" className="text-sm font-medium text-foreground">
              Work setup
            </label>
            <select
              id="discover-remote"
              value={remote}
              onChange={(e) => setRemote(e.target.value as "ANY" | "REMOTE" | "HYBRID" | "ON_SITE")}
              className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            >
              <option value="ANY">Any</option>
              <option value="REMOTE">Remote</option>
              <option value="HYBRID">Hybrid</option>
              <option value="ON_SITE">On-site</option>
            </select>
          </div>
          <div className="min-w-[12rem] space-y-2">
            <label htmlFor="discover-employment" className="text-sm font-medium text-foreground">
              Employment
            </label>
            <select
              id="discover-employment"
              multiple
              value={employmentTypes}
              onChange={(e) =>
                setEmploymentTypes(
                  Array.from(e.target.selectedOptions, (option) => option.value)
                )
              }
              className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              title="Hold Ctrl/Cmd to select multiple"
            >
              <option value="FULL_TIME">Full-time</option>
              <option value="PART_TIME">Part-time</option>
              <option value="CONTRACT">Contract</option>
              <option value="INTERNSHIP">Internship</option>
              <option value="TEMPORARY">Temporary</option>
            </select>
          </div>
          <Button onClick={startDiscovery} loading={starting} loadingText="Starting…">
            <Search className="size-4 mr-2" aria-hidden /> Start discovery
          </Button>
          <Button variant="outline" onClick={refresh} disabled={starting}>
            <RefreshCw className="size-4 mr-2" aria-hidden /> Refresh
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Comma-separate multiple keywords or locations. Work setup and employment apply to this run. Terms
          override your saved search preferences for this run only.
        </p>
        {sources.length > 0 ? (
          <div className="space-y-1.5 rounded-md border border-border bg-surface-secondary p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-foreground">
                Discovery{runStatus ? ` · ${runStatus.toLowerCase()}` : ""}
              </span>
              {running ? <span className="text-xs text-muted-foreground">live…</span> : null}
            </div>
            <ul className="space-y-1">
              {sources.map((s) => (
                <li key={s.sourceId} className="flex items-center gap-2 text-xs">
                  <Badge variant={s.status === "ok" ? "success" : s.status === "error" ? "danger" : "neutral"}>
                    {s.status}
                  </Badge>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">{s.providerType}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {s.fetched} fetched · {s.new} new · {s.duplicates} dup
                    {s.status === "error" ? " · error" : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {summary ? <p className="text-sm text-muted-foreground">{summary}</p> : null}
      </Section>

      <Section title="Discovered jobs" description="Newest first. Select a row to see its fit and next step.">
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
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Filter discovered jobs">
              <Input
                type="search"
                aria-label="Search jobs"
                placeholder="Search role, company, location or source"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-9 max-w-xs"
              />
              <label htmlFor="assessment-filter" className="sr-only">
                Assessment
              </label>
              <select
                id="assessment-filter"
                value={assessment}
                onChange={(e) => setAssessment(e.target.value as typeof assessment)}
                className="h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                <option value="ALL">All jobs</option>
                <option value="ABOVE">Above threshold ({minFitScore}+)</option>
                <option value="ASSESSED">Assessed</option>
                <option value="UNASSESSED">Not assessed</option>
              </select>
              <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                {visible.length} shown{jobs.length < total ? ` · ${total} total` : ""}
              </span>
            </div>
          <div className={cn("grid gap-4", selected && "lg:grid-cols-[minmax(0,1fr)_22rem]")}>
            <div className="min-w-0 overflow-x-auto rounded-md border border-border bg-surface">
              <table className="w-full min-w-[40rem] text-sm">
                <caption className="sr-only">Discovered jobs, {visible.length} shown</caption>
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th scope="col" className="px-3 py-2 font-medium">Role</th>
                    <th scope="col" className="px-3 py-2 font-medium">Source</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Fit</th>
                    <th scope="col" className="px-3 py-2 font-medium">Application</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((job) => {
                    const busy = busyJobId === job.id;
                    const active = job.id === selectedId;
                    return (
                      <tr
                        key={job.id}
                        aria-selected={active}
                        onClick={() => setSelectedId(job.id)}
                        className={cn(
                          "cursor-pointer border-b border-border last:border-b-0 transition-colors hover:bg-surface-secondary",
                          active && "bg-primary/5 shadow-[inset_3px_0_0_0_var(--primary)]"
                        )}
                      >
                        <td className="px-3 py-2">
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              aria-hidden
                              className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-xs font-semibold text-primary"
                            >
                              {job.company.trim().slice(0, 2).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <div className="max-w-[22rem] truncate font-medium text-foreground">{job.title}</div>
                              <div className="max-w-[22rem] truncate text-xs text-muted-foreground">
                                {job.company}
                                {job.location ? ` · ${job.location}` : ""}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-xs text-muted-foreground">{job.sourceName ?? "—"}</td>
                        <td className="px-3 py-2">
                          <div className="flex justify-end">
                            <FitMeter score={job.score} />
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          {job.applicationId ? (
                            <Badge variant={job.applicationStatus === "READY_TO_APPLY" ? "success" : "primary"}>
                              {(job.applicationStatus ?? "").replace(/_/g, " ").toLowerCase()}
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">Not tracked</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                            <Button size="sm" variant="outline" onClick={() => handleAssess(job)} disabled={busy} loading={busy}>
                              {job.score === null ? "Assess" : "Re-assess"}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {visible.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-sm text-muted-foreground">
                        No jobs match these filters.{" "}
                        <button
                          type="button"
                          onClick={() => {
                            setQuery("");
                            setAssessment("ALL");
                          }}
                          className="text-primary underline-offset-4 hover:underline"
                        >
                          Clear filters
                        </button>
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>

            {jobs.length < total ? (
              <div className="flex justify-center py-3">
                <Button variant="outline" onClick={loadMore} loading={loadingMore} loadingText="Loading…">
                  Load more jobs
                </Button>
              </div>
            ) : null}

            {selected ? (
              <div className="lg:sticky lg:top-16 lg:self-start">
                <JobDetailPanel
                  key={selected.id}
                  job={selected}
                  busy={busyJobId === selected.id}
                  canPrepare={selected.applicationId === null && selected.score !== null && selected.score >= minFitScore}
                  minFitScore={minFitScore}
                  onClose={() => setSelectedId(null)}
                  onAssess={() => handleAssess(selected)}
                  onPrepare={() => handlePrepare(selected)}
                />
              </div>
            ) : null}
          </div>
          </div>
        )}
      </Section>
    </div>
  );
}

/** Map the run's stored per-source results into the live status rows. */
function asSources(sourceResults: unknown): SourceStatus[] {
  const list = (sourceResults as { sources?: unknown } | null | undefined)?.sources;
  if (!Array.isArray(list)) return [];
  return list.map((item) => {
    const r = (item ?? {}) as Record<string, unknown>;
    return {
      sourceId: String(r.sourceId ?? ""),
      providerType: String(r.providerType ?? "source"),
      status: String(r.status ?? "unknown"),
      message: typeof r.message === "string" ? r.message : undefined,
      fetched: Number(r.fetched ?? r.count ?? 0),
      new: Number(r.new ?? 0),
      duplicates: Number(r.duplicates ?? 0),
    };
  });
}

/** One-line summary shown when a run finishes. */
function summarizeRun(run: RunRecord): string {
  const sources = asSources(run.sourceResults);
  const failed = sources.filter((s) => s.status !== "ok").length;
  const fresh = sources.reduce((n, s) => n + s.new, 0);
  const text = `Found ${run.discovered ?? 0} jobs, ${fresh} new, ${run.matched ?? 0} assessed.`;
  return failed > 0 ? `${text} ${failed} source(s) did not respond successfully; see Settings.` : text;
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
