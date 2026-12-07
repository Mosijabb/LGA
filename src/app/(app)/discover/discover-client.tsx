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
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FitMeter } from "@/components/ui/fit-meter";
import { FilterBar, FilterSearch, FilterSelect } from "@/components/ui/filter-controls";
import { DetailAside, detailGridClass } from "@/components/layout/detail-aside";
import { CompanyLogo } from "@/features/applications/company-logo";
import { statusLabel } from "@/app/(app)/applications/status";
import { toast } from "@/lib/feedback/toast";
import { cn } from "@/lib/utils";
import { assessJob, prepareJob } from "@/features/job-discovery/job-actions";
import { Check, Search, RefreshCw } from "lucide-react";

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
  /** Skipped by a Job Preferences exclusion. */
  excluded: number;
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
  defaultRemote?: "ANY" | "REMOTE";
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
  const [remote, setRemote] = useState<"ANY" | "REMOTE">(defaultRemote);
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

  const closePanel = () => setSelectedId(null);
  const td = "h-[58px] border-b border-line-soft px-3.5 align-middle";
  const th = "h-9 whitespace-nowrap border-b border-border bg-muted/40 px-3.5 text-left text-[12.5px] font-[550] text-muted-foreground";

  return (
    <div className="space-y-3">
      <Header
        title="Discover Jobs"
        description="Search every enabled job source and assess the results against your Master CV."
        className="mb-2"
      />

      <Section
        card
        title="Discovery"
        description={`${total} job${total === 1 ? "" : "s"} discovered in this workspace. Enter search terms, then start discovery.`}
        actions={
          <>
            <Button variant="default" onClick={refresh} disabled={starting}>
              <RefreshCw className="size-4" aria-hidden /> Refresh
            </Button>
            <Button onClick={startDiscovery} loading={starting} loadingText="Starting…">
              <Search className="size-4" aria-hidden /> Start discovery
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_12rem]">
          <div className="space-y-2">
            <Label htmlFor="discover-keywords">Keywords</Label>
            <Input
              id="discover-keywords"
              placeholder="e.g. python, data engineer, research"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !running) void startDiscovery();
              }}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="discover-locations">Location</Label>
            <Input
              id="discover-locations"
              placeholder="e.g. Remote, Stockholm"
              value={locationTerm}
              onChange={(e) => setLocationTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !running) void startDiscovery();
              }}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="discover-remote">Work setup</Label>
            <select
              id="discover-remote"
              value={remote}
              onChange={(e) => setRemote(e.target.value as "ANY" | "REMOTE")}
              className="sel block w-full"
            >
              {/* Sources can only be asked for remote jobs; none of them filters
                  hybrid or on-site, so those are not offered here. */}
              <option value="ANY">Any</option>
              <option value="REMOTE">Remote only</option>
            </select>
          </div>
        </div>
        <fieldset className="mt-3">
          <legend className="mb-2 text-[13px] font-[550] text-text-2">Employment</legend>
          <div className="flex flex-wrap gap-1.5">
            {[
  { value: "FULL_TIME", label: "Full-time" },
  { value: "PART_TIME", label: "Part-time" },
  { value: "CONTRACT", label: "Contract" },
  { value: "INTERNSHIP", label: "Internship" },
  { value: "TEMPORARY", label: "Temporary" },
].map((o) => {
              const on = employmentTypes.includes(o.value);
              return (
                <button
                  key={o.value}
                  type="button"
                  className="chk"
                  aria-pressed={on}
                  onClick={() =>
                    setEmploymentTypes((prev) => (on ? prev.filter((v) => v !== o.value) : [...prev, o.value]))
                  }
                >
                  <Check className="size-3.5" aria-hidden />
                  {o.label}
                </button>
              );
            })}
          </div>
        </fieldset>
        <p className="mt-3 text-[12.5px] text-muted-foreground">
          Comma-separate multiple keywords or locations. Work setup and employment apply to this run. Terms
          override your saved search preferences for this run only.
        </p>
        {sources.length > 0 ? (
          <div className="mt-3 space-y-1.5 rounded border border-border bg-background p-3">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-foreground">
                Discovery{runStatus ? ` · ${runStatus.toLowerCase()}` : ""}
              </span>
              {running ? <span className="animate-pulse text-[12.5px] text-muted-foreground">live…</span> : null}
            </div>
            <ul className="space-y-1">
              {sources.map((s) => (
                <li key={s.sourceId} className="flex items-center gap-2 text-[12.5px]">
                  <Badge variant={s.status === "ok" ? "success" : s.status === "error" ? "danger" : "neutral"}>
                    {s.status}
                  </Badge>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">{s.providerType}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {s.fetched} fetched · {s.new} new · {s.duplicates} already saved
                    {s.excluded > 0 ? ` · ${s.excluded} excluded` : ""}
                    {s.status === "error" ? " · error" : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {summary ? <p className="mt-3 text-[13px] text-muted-foreground">{summary}</p> : null}
      </Section>

      <div className="pt-3">
        <h2 className="text-[14px] font-[620] tracking-[-0.005em] text-foreground">Discovered jobs</h2>
        <p className="text-[13px] text-muted-foreground">Newest first. Select a row to see its fit and next step.</p>
      </div>

      {jobs.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Search className="size-6" aria-hidden />}
            title="No jobs discovered yet"
            description="Configure and test a job source in Settings, then start discovery."
            action={
              <Button asChild variant="outline">
                <Link href="/settings/sources">Set up job sources</Link>
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <FilterBar label="Filter discovered jobs" className="mb-0">
            <FilterSearch
              id="discover-search"
              label="Search jobs"
              placeholder="Search role, company, location or source"
              value={query}
              onChange={setQuery}
              className="sm:w-80"
            />
            <FilterSelect
              id="assessment-filter"
              label="Assessment"
              value={assessment}
              onChange={(v) => setAssessment(v as typeof assessment)}
              options={[
                { value: "ALL", label: "All jobs" },
                { value: "ABOVE", label: `Above threshold (${minFitScore}+)` },
                { value: "ASSESSED", label: "Assessed" },
                { value: "UNASSESSED", label: "Not assessed" },
              ]}
            />
            <span className="ml-auto text-[13px] tabular-nums text-muted-foreground">
              {visible.length} shown{jobs.length < total ? ` · ${total} total` : ""}
            </span>
          </FilterBar>

          {/* The detail column only appears once a job is selected. */}
          <div className={detailGridClass(selected !== null)}>
            <div className="min-w-0">
              <Card className="overflow-hidden">
                <div className="relative overflow-x-auto">
                  <table className="w-full border-collapse sm:min-w-[40rem]">
                    <caption className="sr-only">Discovered jobs, {visible.length} shown</caption>
                    <thead>
                      <tr>
                        <th scope="col" className={th}>Role</th>
                        <th scope="col" className={th}>Fit</th>
                        <th scope="col" className={cn(th, "hidden 2xl:table-cell")}>Source</th>
                        <th scope="col" className={cn(th, "hidden md:table-cell")}>Application</th>
                        <th scope="col" className={cn(th, "hidden text-right sm:table-cell")}>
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
                            tabIndex={0}
                            aria-selected={active}
                            onClick={() => setSelectedId(job.id)}
                            onKeyDown={(e) => {
                              if (e.target !== e.currentTarget) return;
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setSelectedId(job.id);
                              }
                            }}
                            className={cn(
                              "cursor-pointer transition-colors duration-[120ms] [&:last-child>td]:border-b-0 focus-visible:outline-offset-[-2px]",
                              active ? "bg-primary-soft shadow-[inset_3px_0_0_var(--primary)]" : "hover:bg-primary-soft/40"
                            )}
                          >
                            <td className={td}>
                              <div className="flex min-w-0 items-center gap-3">
                                <CompanyLogo name={job.company} className="hidden sm:grid" />
                                <div className="min-w-0">
                                  <div className="max-w-[58vw] truncate font-[580] text-foreground sm:max-w-[22rem]">{job.title}</div>
                                  <div className="max-w-[22rem] truncate text-[12.5px] text-muted-foreground">
                                    {job.company}
                                    {job.location ? ` · ${job.location}` : ""}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className={td}>
                              <FitMeter score={job.score} className="min-w-[70px]" />
                            </td>
                            <td className={cn(td, "hidden whitespace-nowrap text-[13px] text-muted-foreground 2xl:table-cell")}>
                              {job.sourceName ?? "—"}
                            </td>
                            <td className={cn(td, "hidden md:table-cell")}>
                              {job.applicationId ? (
                                <Badge variant={job.applicationStatus === "READY_TO_APPLY" ? "success" : "primary"}>
                                  {statusLabel(job.applicationStatus ?? "")}
                                </Badge>
                              ) : (
                                <span className="text-[12.5px] text-muted-foreground">Not tracked</span>
                              )}
                            </td>
                            <td className={cn(td, "hidden text-right sm:table-cell")}>
                              <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                                <Button size="sm" variant="default" onClick={() => handleAssess(job)} disabled={busy} loading={busy}>
                                  {job.score === null ? "Assess" : "Re-assess"}
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {visible.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-3 py-10 text-center text-muted-foreground">
                            <b className="mb-1 block text-[14.5px] font-semibold text-foreground">No jobs match these filters</b>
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
              </Card>

              {jobs.length < total ? (
                <div className="flex justify-center py-3">
                  <Button variant="default" onClick={loadMore} loading={loadingMore} loadingText="Loading…">
                    Load more jobs
                  </Button>
                </div>
              ) : null}
            </div>

            <DetailAside
              open={selected !== null}
              onClose={closePanel}
              label="Job details"
              hideColumnWhenClosed
            >
              {selected ? (
                <JobDetailPanel
                  key={selected.id}
                  job={selected}
                  busy={busyJobId === selected.id}
                  canPrepare={selected.applicationId === null && selected.score !== null && selected.score >= minFitScore}
                  minFitScore={minFitScore}
                  onClose={closePanel}
                  onAssess={() => handleAssess(selected)}
                  onPrepare={() => handlePrepare(selected)}
                />
              ) : null}
            </DetailAside>
          </div>
        </>
      )}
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
      excluded: Number(r.excluded ?? 0),
    };
  });
}

/** One-line summary shown when a run finishes. */
function summarizeRun(run: RunRecord): string {
  const sources = asSources(run.sourceResults);
  const failed = sources.filter((s) => s.status !== "ok").length;
  const fresh = sources.reduce((n, s) => n + s.new, 0);
  const excluded = sources.reduce((n, s) => n + s.excluded, 0);
  const skipped = excluded > 0 ? ` ${excluded} skipped by your exclusions.` : "";
  const text = `Found ${run.discovered ?? 0} jobs, ${fresh} new, ${run.matched ?? 0} assessed.${skipped}`;
  return failed > 0 ? `${text} ${failed} source(s) did not respond successfully; see Settings → Job sources.` : text;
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
