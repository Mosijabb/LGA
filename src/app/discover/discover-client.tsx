"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Header } from "@/components/layout/header";
import { Section } from "@/components/layout/section";
import { Card, CardBody, CardHeader, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, RefreshCw, ChevronRight, Plus, Clock, Mail, ShieldAlert } from "lucide-react";
import { toast } from "@/lib/feedback/toast";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { Progress } from "@/components/ui/progress";

interface JobRow {
  id: string;
  title: string;
  company: string;
  location: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string | null;
  employmentType: string | null;
  sourceUrl: string;
  description: string | null;
  firstSeenAt: Date;
  score: number;
  band: string;
  status: string;
  source: { id: string; kind: string; name: string } | null;
  hasApplication: boolean;
}

interface SortOption {
  value: string;
  label: string;
}

const SORT_OPTIONS: SortOption[] = [
  { value: "score_desc", label: "Match score (high to low)" },
  { value: "score_asc", label: "Match score (low to high)" },
  { value: "firstSeenAt_desc", label: "Discovery date (newest first)" },
  { value: "firstSeenAt_asc", label: "Discovery date (oldest first)" },
  { value: "relevance", label: "Relevance" },
];

const PAGE_SIZE = 20;

const STATUS_OPTIONS: { id: string; label: string }[] = [
  { id: "", label: "All" },
  { id: "NEW", label: "New" },
  { id: "SEEN", label: "Seen" },
  { id: "INTERESTED", label: "Interested" },
  { id: "IGNORED", label: "Ignored" },
  { id: "ARCHIVED", label: "Archived" },
];

export function DiscoverClient({ initialJobs }: { initialJobs: any[] }) {
  const [jobs, setJobs] = useState<JobRow[]>(mapJobs(initialJobs));
  const [total, setTotal] = useState(initialJobs.length);
  const [offset, setOffset] = useState(0);
  const [selectedJob, setSelectedJob] = useState<JobRow | null>(null);
  const [query, setQuery] = useState("");
  const [minScore, setMinScore] = useState(0);
  const [sortBy, setSortBy] = useState("score_desc");
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchProgress, setSearchProgress] = useState<{ processed: number; total: number; failed: number } | null>(null);
  const [actionLoading, setActionLoading] = useState<Record<string, boolean>>({});
  const abortRef = useRef<AbortController | null>(null);

  const fetchJobs = useCallback(async (newOffset = 0, replace = true) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      params.set("q", query);
      params.set("minScore", minScore.toString());
      if (statusFilter) params.set("status", statusFilter);
      params.set("limit", PAGE_SIZE.toString());
      params.set("offset", newOffset.toString());
      const res = await fetch(`/api/jobs?${params.toString()}`, {
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error?.message || "Failed to load jobs");
      }

      const data = await res.json();
      const fetchedJobs = mapJobs(data.data.jobs);
      const sorted = sortJobs(fetchedJobs, sortBy);

      if (replace) {
        setJobs(sorted);
        setOffset(newOffset);
      } else {
        setJobs((prev) => [...prev, ...sorted]);
      }
      setTotal(data.data.total);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Failed to load jobs");
      toast.error("Failed to load jobs");
    } finally {
      if (!abortRef.current?.signal.aborted) {
        setLoading(false);
      }
    }
  }, [query, minScore, statusFilter, sortBy, offset]);

  useEffect(() => {
    fetchJobs(0, true);
  }, [fetchJobs]);

  const handleStartSearch = async () => {
    setSearchLoading(true);
    setSearchProgress(null);
    setError(null);

    try {
      const res = await fetch("/api/search/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error?.message || "Failed to start search");
      }

      const data = await res.json();
      const runId = data.data.runId;
      toast.success(`Discovery started (run ${runId.slice(-8)})`);

      let polls = 0;
      const maxPolls = 30;
      while (polls < maxPolls) {
        await new Promise((r) => setTimeout(r, 2000));
        polls += 1;

        try {
          const runRes = await fetch(`/api/search/runs/${runId}`, {
            headers: { "Content-Type": "application/json" },
          });
          if (runRes.ok) {
            const runData = await runRes.json();
            const run = runData.data.run;
            setSearchProgress({
              processed: run.processedItems,
              total: run.totalItems,
              failed: run.failedItems,
            });

            if (run.status === "SUCCEEDED" || run.status === "FAILED") {
              toast.success(
                `Discovery complete: ${run.discovered} found, ${run.newListings} new, ${run.matched} matched`
              );
              setSearchLoading(false);
              await fetchJobs(0, true);
              return;
            }
          }
        } catch {
          // Polling errors are non-fatal
        }
      }

      toast.warning("Discovery is still running in the background. Check search history for progress.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start search");
      toast.error("Failed to start search");
    } finally {
      setSearchLoading(false);
    }
  };

  const handleRefresh = async () => {
    await fetchJobs(0, true);
  };

  const handlePageChange = (newOffset: number) => {
    fetchJobs(newOffset, true);
  };

  const handleJobAction = async (jobId: string, status: string, label: string) => {
    setActionLoading((prev) => ({ ...prev, [jobId]: true }));
    try {
      const res = await fetch(`/api/jobs/${jobId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error?.message || `Failed to ${label.toLowerCase()}`);
      }

      toast.success(`Job ${label.toLowerCase()}`);
      setJobs((prev) =>
        prev.map((j) => (j.id === jobId ? { ...j, status } : j))
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed to ${label.toLowerCase()}`);
    } finally {
      setActionLoading((prev) => {
        const { [jobId]: _, ...rest } = prev;
        return rest;
      });
    }
  };

  const handleAddToApplication = async (job: JobRow) => {
    setActionLoading((prev) => ({ ...prev, [job.id]: true }));
    try {
      await fetch(`/api/jobs/${job.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "INTERESTED" }),
      });

      const res = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: job.id,
          status: "INTERESTED",
          note: "Added from Discover",
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error?.message || "Failed to add to applications");
      }

      toast.success("Added to applications");
      setJobs((prev) =>
        prev.map((j) => (j.id === job.id ? { ...j, status: "INTERESTED", hasApplication: true } : j))
      );
      setSelectedJob(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add to applications");
    } finally {
      setActionLoading((prev) => {
        const { [job.id]: _, ...rest } = prev;
        return rest;
      });
    }
  };

  const handleSelectJob = (job: JobRow) => {
    setSelectedJob(job);
    setError(null);
  };

  const pageCount = Math.ceil(total / PAGE_SIZE);
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;

  return (
    <div className="space-y-6">
      <Header title="Discover Jobs" description="Find and evaluate new opportunities." />

      {error && (
        <ErrorState
          title="Unable to load jobs"
          description={error}
          onRetry={() => fetchJobs(0, true)}
          retryLabel="Retry"
        />
      )}

      <Section
        title="Search Controls"
        actions={
          <div className="flex items-center gap-2">
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setOffset(0);
              }}
              placeholder="Search jobs or companies…"
              className="w-64"
            />
            <Button
              onClick={handleStartSearch}
              disabled={searchLoading}
              loading={searchLoading}
            >
              <Search className="size-4 mr-2" /> Start Discovery
            </Button>
            <Button variant="outline" onClick={handleRefresh} disabled={loading || searchLoading}>
              <RefreshCw className="size-4 mr-2" /> Refresh
            </Button>
          </div>
        }
      >
        {searchProgress && (
          <div className="flex items-center gap-4 py-2 border-t border-border">
            <div className="flex-1">
              <Progress
                value={
                  searchProgress.total > 0
                    ? Math.round((searchProgress.processed / searchProgress.total) * 100)
                    : null
                }
                aria-label="Discovery progress"
              />
            </div>
            <span className="text-xs text-muted-foreground">
              {searchProgress.processed}/{searchProgress.total} processed
              {searchProgress.failed > 0 ? `, ${searchProgress.failed} failed` : ""}
            </span>
          </div>
        )}
        <div className="flex items-center gap-4 pt-2">
          <Label htmlFor="min-score">Min match score</Label>
          <Select
            value={minScore.toString()}
            onValueChange={(v) => {
              setMinScore(Number(v));
              setOffset(0);
            }}
          >
            <SelectTrigger id="min-score" className="w-20">
              <SelectValue>{minScore}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {[0, 20, 40, 60, 80].map((s) => (
                <SelectItem key={s} value={s.toString()}>{s}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Label htmlFor="sort-by">Sort by</Label>
          <Select
            value={sortBy}
            onValueChange={(v) => {
              setSortBy(v);
              setOffset(0);
            }}
          >
            <SelectTrigger id="sort-by" className="w-32">
              <SelectValue>{SORT_OPTIONS.find((o) => o.value === sortBy)?.label}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Label htmlFor="status-filter">Status</Label>
          <Select
            value={statusFilter ?? ""}
            onValueChange={(v) => {
              setStatusFilter(v || null);
              setOffset(0);
            }}
          >
            <SelectTrigger id="status-filter" className="w-24">
              <SelectValue>{statusFilter || "All"}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.label}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
      </Section>

      <div className="flex flex-col lg:flex-row gap-6">
        <div className="flex-1 min-w-0">
          <Section title="Results" description={`${jobs.length} of ${total} jobs`}>
            {jobs.length === 0 && total > 0 ? (
              <EmptyState
                title="No matching jobs"
                description="Try adjusting your search or filters."
                action={
                  <Button onClick={handleRefresh} variant="outline">
                    <RefreshCw className="size-4 mr-2" /> Refresh
                  </Button>
                }
              />
            ) : (
              <div className="rounded-md border border-border bg-surface overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-surface-secondary text-left text-xs text-muted-foreground">
                      <th className="px-4 py-3 font-medium">Title</th>
                      <th className="px-4 py-3 font-medium">Company</th>
                      <th className="px-4 py-3 font-medium">Location</th>
                      <th className="px-4 py-3 font-medium text-right">Salary</th>
                      <th className="px-4 py-3 font-medium text-right">Type</th>
                      <th className="px-4 py-3 font-medium text-right">Score</th>
                      <th className="px-4 py-3 font-medium text-right">Status</th>
                      <th className="px-4 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {jobs.map((job) => (
                      <tr
                        key={job.id}
                        className="border-b border-border cursor-pointer hover:bg-surface-secondary/50 transition-colors group"
                        onClick={() => handleSelectJob(job)}
                      >
                        <td className="px-4 py-3 font-medium">{job.title}</td>
                        <td className="px-4 py-3">{job.company}</td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {job.location ?? "—"}
                        </td>
                        <td className="px-4 py-3 text-right text-muted-foreground text-sm">
                          {job.salaryMin !== null && job.salaryMax !== null
                            ? `${job.currency ?? ""} ${job.salaryMin}–${job.salaryMax}`
                            : job.salaryMin !== null
                              ? `${job.currency ?? ""} ${job.salaryMin}+`
                              : "—"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Badge variant="neutral" className="text-xs">
                            {job.employmentType ?? "—"}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right font-medium">
                          {job.score}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Badge variant={statusVariant(job.status)} className="text-xs">
                            {job.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {job.hasApplication ? (
                              <Badge variant="outline" className="text-xs">Applied</Badge>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAddToApplication(job);
                                }}
                                disabled={actionLoading[job.id]}
                                loading={actionLoading[job.id]}
                              >
                                <Plus className="size-3 mr-1" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {pageCount > 1 && (
                  <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-surface-secondary/50 text-sm">
                    <div className="text-muted-foreground">
                      Page {currentPage} of {pageCount}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={currentPage === 1 || loading}
                        onClick={() => handlePageChange(offset - PAGE_SIZE)}
                      >
                        <ChevronRight className="size-3 rotate-180 mr-1" /> Prev
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={currentPage >= pageCount || loading}
                        onClick={() => handlePageChange(offset + PAGE_SIZE)}
                      >
                        Next <ChevronRight className="size-3 ml-1" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </Section>
        </div>

        <div className="lg:w-[420px] flex-shrink-0">
          {selectedJob ? (
            <JobDetail
              job={selectedJob}
              actionLoading={actionLoading}
              onClose={() => setSelectedJob(null)}
              onInterested={() => handleJobAction(selectedJob.id, "INTERESTED", "Interested")}
              onIgnore={() => handleJobAction(selectedJob.id, "IGNORED", "Ignored")}
              onArchive={() => handleJobAction(selectedJob.id, "ARCHIVED", "Archived")}
              onAddToApplication={() => handleAddToApplication(selectedJob)}
            />
          ) : (
            <EmptyDetail />
          )}
        </div>
      </div>
    </div>
  );
}

function statusVariant(status: string): "neutral" | "primary" | "success" | "warning" | "danger" {
  switch (status) {
    case "INTERESTED":
      return "primary";
    case "IGNORED":
      return "neutral";
    case "ARCHIVED":
      return "neutral";
    case "APPLIED":
      return "success";
    default:
      return "neutral";
  }
}

function sortJobs(jobs: JobRow[], sortBy: string): JobRow[] {
  const sorted = [...jobs];
  switch (sortBy) {
    case "score_desc":
      return sorted.sort((a, b) => b.score - a.score);
    case "score_asc":
      return sorted.sort((a, b) => a.score - b.score);
    case "firstSeenAt_desc":
      return sorted.sort(
        (a, b) => new Date(b.firstSeenAt).getTime() - new Date(a.firstSeenAt).getTime()
      );
    case "firstSeenAt_asc":
      return sorted.sort(
        (a, b) => new Date(a.firstSeenAt).getTime() - new Date(b.firstSeenAt).getTime()
      );
    case "relevance":
    default:
      return sorted.sort((a, b) => b.score - a.score);
  }
}

function mapJobs(rows: any[]): JobRow[] {
  return rows.map((j) => ({
    id: j.id,
    title: j.title,
    company: j.company,
    location: j.location,
    salaryMin: j.salaryMin ? Number(j.salaryMin) : null,
    salaryMax: j.salaryMax ? Number(j.salaryMax) : null,
    currency: j.currency,
    employmentType: j.employmentType,
    sourceUrl: j.sourceUrl,
    description: j.rawPayload?.description ?? null,
    firstSeenAt: j.firstSeenAt,
    score: j.matches?.[0]?.score ?? 0,
    band: j.matches?.[0]?.band ?? "—",
    status: j.status,
    source: j.source,
    hasApplication: j._count?.applications > 0,
  }));
}

function JobDetail({
  job,
  actionLoading,
  onClose,
  onInterested,
  onIgnore,
  onArchive,
  onAddToApplication,
}: {
  job: JobRow;
  actionLoading: Record<string, boolean>;
  onClose: () => void;
  onInterested: () => void;
  onIgnore: () => void;
  onArchive: () => void;
  onAddToApplication: () => void;
}) {
  return (
    <Card className="h-full">
      <CardHeader className="flex items-start justify-between gap-2 pb-2">
        <div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <ChevronRight className="size-4" />
          </Button>
          <h2 className="text-lg font-semibold text-foreground">{job.title}</h2>
          <p className="text-sm text-muted-foreground">{job.company}</p>
        </div>
      </CardHeader>
      <CardBody className="space-y-4">
        <div className="flex items-center gap-2">
          <Badge variant="neutral">{job.band}</Badge>
          <span className="text-xs font-mono text-muted-foreground">Score: {job.score}</span>
        </div>
        {job.source && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldAlert className="size-3.5 mr-1" /> Source: {job.source.name} ({job.source.kind})
          </div>
        )}
        {job.sourceUrl && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Mail className="size-3.5 mr-1" /> Application URL:{job.sourceUrl && (
              <a
                href={job.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline underline-offset-4 hover:no-underline"
              >
                Apply on source site
              </a>
            )}
          </div>
        )}
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Clock className="size-3.5 mr-1" /> {job.location ?? "Location not specified"}
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>{job.employmentType ?? "Employment type not specified"}</span>
        </div>
        {job.salaryMin !== null || job.salaryMax !== null && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>
              {job.currency ?? ""} {job.salaryMin !== null ? job.salaryMin : ""}–
              {job.salaryMax !== null ? job.salaryMax : ""}
            </span>
          </div>
        )}
        {job.description && (
          <div className="pt-2 border-t border-border">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
              Description
            </h4>
            <p className="text-sm text-muted-foreground line-clamp-4">{job.description}</p>
          </div>
        )}
        <CardFooter className="flex flex-col gap-2 pt-4 border-t border-border">
          <div className="flex items-center justify-between gap-2">
            <Button
              onClick={onInterested}
              disabled={actionLoading[job.id]}
              variant={job.status === "INTERESTED" ? "secondary" : "primary"}
              size="sm"
            >
              {job.status === "INTERESTED" ? "Marked Interested" : "Interested"}
            </Button>
            <Button
              onClick={onIgnore}
              disabled={actionLoading[job.id]}
              variant={job.status === "IGNORED" ? "secondary" : "outline"}
              size="sm"
            >
              {job.status === "IGNORED" ? "Marked Ignored" : "Ignore"}
            </Button>
          </div>
          <div className="flex items-center justify-between gap-2">
            <Button
              onClick={onArchive}
              disabled={actionLoading[job.id]}
              variant={job.status === "ARCHIVED" ? "secondary" : "outline"}
              size="sm"
            >
              {job.status === "ARCHIVED" ? "Marked Archived" : "Archive"}
            </Button>
            <Button
              onClick={onAddToApplication}
              disabled={job.hasApplication || actionLoading[job.id]}
              variant={job.hasApplication ? "secondary" : "primary"}
              size="sm"
            >
              {job.hasApplication ? "Already Applied" : "Add to Applications"}
            </Button>
          </div>
        </CardFooter>
      </CardBody>
    </Card>
  );
}

function EmptyDetail() {
  return (
    <Card className="h-full flex flex-col items-center justify-center text-center p-8">
      <Search className="size-12 text-muted-foreground mb-4" />
      <h3 className="font-semibold text-foreground">Select a job</h3>
      <p className="text-sm text-muted-foreground mt-2">
        Click a job in the results to view details.
      </p>
    </Card>
  );
}
