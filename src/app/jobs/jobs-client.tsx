"use client";

import { useState, useCallback, useMemo, useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/feedback/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { DataTable } from "@/components/ui/data-table";
import { JobsFilters } from "./_components/JobsFilters";
import { formatDateTime } from "@/lib/utils";

export interface JobListingItem {
  id: string;
  title: string;
  company: string;
  location: string;
  employmentType: string | null;
  salaryMin: string | null;
  salaryMax: string | null;
  currency: string | null;
  isRemote: boolean;
  status: string;
  firstSeenAt: string;
  lastSeenAt: string;
  sourceUrl: string;
  source: { id: string; kind: string; name: string } | null;
  sources: { id: string; kind: string; name: string }[];
  score: number | null;
  band: string | null;
  applicationId: string | null;
  applicationStatus: string | null;
}

export interface JobsClientProps {
  minFitScore: number;
  sources: { id: string; name: string; kind: string }[];
  employmentTypes: string[];
  locations: string[];
}

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "NEW", label: "New" },
  { value: "READY_TO_APPLY", label: "Ready to apply" },
  { value: "APPLIED", label: "Applied" },
  { value: "SCREENING", label: "Screening" },
  { value: "INTERVIEWING", label: "Interviewing" },
  { value: "OFFER", label: "Offer" },
  { value: "REJECTED", label: "Rejected" },
  { value: "WITHDRAWN", label: "Withdrawn" },
  { value: "ARCHIVED", label: "Archived" },
] as const;

function getStatusVariant(status: string): "neutral" | "primary" | "success" | "warning" | "danger" | "outline" {
  const s = status.toUpperCase();
  if (["OFFER", "READY_TO_APPLY", "SHORTLISTED", "ASSESSED", "SUCCEEDED", "COMPLETED"].includes(s)) return "success";
  if (["AWAITING_ASSESSMENT", "AWAITING_APPROVAL", "PREPARING_APPLICATION", "INTERVIEW", "RUNNING", "PENDING", "QUEUED"].includes(s)) return "warning";
  if (["REJECTED", "WITHDRAWN", "FAILED", "ARCHIVED", "CANCELLED"].includes(s)) return "danger";
  if (["APPLIED", "DISCOVERED", "INTERVIEWING", "RUNNING"].includes(s)) return "primary";
  return "neutral";
}

function getScoreColor(score: number) {
  if (score >= 90) return "success";
  if (score >= 75) return "primary";
  if (score >= 50) return "warning";
  return "danger";
}

export function JobsClient({ minFitScore, sources, employmentTypes, locations }: JobsClientProps) {
  const [jobs, setJobs] = useState<JobListingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [_error, setError] = useState<string | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(50);
  const [totalCount, setTotalCount] = useState(0);
  const [starting, setStarting] = useState(false);
  const [runStatus, setRunStatus] = useState<{ status: string; sources: any[] } | null>(null);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);

  const [filters, setFilters] = useState({
    query: "",
    minScore: minFitScore,
    maxScore: 100,
    status: "",
    location: "",
    remote: "",
    employmentType: "",
    sourceId: "",
    dateFoundFrom: "",
    dateFoundTo: "",
    hasApplication: "",
    sortBy: "score",
    sortDir: "desc",
  });

  const fetchJobs = useCallback(async (resetPage = false) => {
    setLoading(true);
    setError(null);
    if (resetPage) setPageIndex(0);
    try {
      const params = new URLSearchParams();
      if (filters.query) params.set("q", filters.query);
      if (filters.minScore !== undefined) params.set("minScore", String(filters.minScore));
      if (filters.maxScore !== undefined) params.set("maxScore", String(filters.maxScore));
      if (filters.status) params.set("status", filters.status);
      if (filters.location) params.set("location", filters.location);
      if (filters.remote) params.set("remote", filters.remote);
      if (filters.employmentType) params.set("employmentType", filters.employmentType);
      if (filters.sourceId) params.set("sourceId", filters.sourceId);
      if (filters.dateFoundFrom) params.set("dateFoundFrom", filters.dateFoundFrom);
      if (filters.dateFoundTo) params.set("dateFoundTo", filters.dateFoundTo);
      if (filters.hasApplication) params.set("hasApplication", filters.hasApplication);
      params.set("sortBy", filters.sortBy);
      params.set("sortDir", filters.sortDir);
      params.set("limit", String(pageSize));
      params.set("offset", String(pageIndex * pageSize));

      const res = await fetch(`/api/jobs?${params.toString()}`);
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.data) throw new Error(body?.error?.message || "Failed to fetch jobs");
      setJobs(body.data.jobs);
      setTotalCount(body.data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch jobs");
      setJobs([]);
    } finally {
      setLoading(false);
    }
  }, [filters, pageIndex, pageSize]);

  useEffect(() => {
    fetchJobs(true);
  }, [fetchJobs]);

  const onQueryChange = (q: string) => setFilters(f => ({ ...f, query: q }));
  const onMinScoreChange = (v: number) => setFilters(f => ({ ...f, minScore: v }));
  const onMaxScoreChange = (v: number) => setFilters(f => ({ ...f, maxScore: v }));
  const onStatusChange = (v: string) => setFilters(f => ({ ...f, status: v }));
  const onLocationChange = (v: string) => setFilters(f => ({ ...f, location: v }));
  const onRemoteChange = (v: string) => setFilters(f => ({ ...f, remote: v }));
  const onEmploymentTypeChange = (v: string) => setFilters(f => ({ ...f, employmentType: v }));
  const onSourceIdChange = (v: string) => setFilters(f => ({ ...f, sourceId: v }));
  const onDateFoundFromChange = (v: string) => setFilters(f => ({ ...f, dateFoundFrom: v }));
  const onDateFoundToChange = (v: string) => setFilters(f => ({ ...f, dateFoundTo: v }));
  const onHasApplicationChange = (v: string) => setFilters(f => ({ ...f, hasApplication: v }));
  const onSortByChange = (v: string) => setFilters(f => ({ ...f, sortBy: v }));
  const onSortDirChange = (v: string) => setFilters(f => ({ ...f, sortDir: v }));

  const hasActiveFilters = useMemo(() =>
    Boolean(
      filters.query ||
      filters.minScore !== minFitScore ||
      filters.maxScore !== 100 ||
      filters.status ||
      filters.location ||
      filters.remote ||
      filters.employmentType ||
      filters.sourceId ||
      filters.dateFoundFrom ||
      filters.dateFoundTo ||
      filters.hasApplication
    )
  , [filters, minFitScore]);

  const onClearFilters = () => setFilters({
    query: "",
    minScore: minFitScore,
    maxScore: 100,
    status: "",
    location: "",
    remote: "",
    employmentType: "",
    sourceId: "",
    dateFoundFrom: "",
    dateFoundTo: "",
    hasApplication: "",
    sortBy: "score",
    sortDir: "desc",
  });

  const onStartDiscoveryClick = async () => {
    setStarting(true);
    try {
      const res = await fetch("/api/discovery/run", { method: "POST" });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Failed to start discovery");
      setRunStatus(body.data);
      setActiveRunId(body.data?.runId ?? null);
    } catch (err) {
      console.error(err);
    } finally {
      setStarting(false);
    }
  };

  const onStartDiscovery = () => {
    onStartDiscoveryClick();
  };

  const sortBy = useMemo(() => ({ key: filters.sortBy, direction: filters.sortDir as "asc" | "desc" }), [filters.sortBy, filters.sortDir]);

  const columns = useMemo(() => [
    {
      accessorKey: "score",
      header: "Score",
      cell: (_value: unknown, row: JobListingItem) =>
        row.score !== null && row.score !== undefined ? (
          <span className={`inline-flex items-center gap-1 font-mono tabular-nums font-medium text-${getScoreColor(row.score)}`}>
            {row.score} / 100
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
      enableSorting: true,
      minWidth: "90px",
    },
    {
      accessorKey: "title",
      header: "Title",
      cell: (_value: unknown, row: JobListingItem) => (
        <div className="max-w-[300px]">
          <p className="font-medium text-foreground truncate">{row.title}</p>
          <p className="text-xs text-muted-foreground truncate">{row.company}</p>
        </div>
      ),
      enableSorting: true,
      minWidth: "250px",
    },
    {
      accessorKey: "location",
      header: "Location",
      cell: (_value: unknown, row: JobListingItem) => (
        <div className="flex items-center gap-2">
          <span className="text-sm text-foreground">{row.location}</span>
          {row.isRemote && <Badge variant="neutral" className="text-xs">Remote</Badge>}
        </div>
      ),
      enableSorting: true,
      minWidth: "140px",
    },
    {
      accessorKey: "employmentType",
      header: "Type",
      cell: (_value: unknown, row: JobListingItem) => (
        <Badge variant="neutral" className="text-xs">
          {row.employmentType || "—"}
        </Badge>
      ),
      enableSorting: true,
      minWidth: "120px",
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: (_value: unknown, row: JobListingItem) => (
        <Badge variant={getStatusVariant(row.status)} className="text-xs">
          {row.status.replace(/_/g, " ")}
        </Badge>
      ),
      enableSorting: true,
      enableFiltering: true,
      filterOptions: STATUS_OPTIONS.map(s => ({ value: s.value, label: s.label })),
      minWidth: "140px",
    },
    {
      accessorKey: "firstSeenAt",
      header: "Found",
      cell: (_value: unknown, row: JobListingItem) => (
        <time className="text-sm font-mono tabular-nums text-foreground" dateTime={row.firstSeenAt}>
          {formatDateTime(row.firstSeenAt)}
        </time>
      ),
      enableSorting: true,
      minWidth: "160px",
    },
    {
      accessorKey: "source",
      header: "Source",
      cell: (_value: unknown, row: JobListingItem) => (
        <span className="text-sm text-muted-foreground">{row.source?.name || "—"}</span>
      ),
      minWidth: "120px",
    },
    {
      accessorKey: "actions",
      header: "",
      cell: (_value: unknown, row: JobListingItem) => (
        <a href={row.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline text-sm">
          View
        </a>
      ),
      minWidth: "60px",
    },
  ], []);

  return (
    <div className="space-y-6">
      <JobsFilters
        query={filters.query}
        onQueryChange={onQueryChange}
        minScore={filters.minScore}
        onMinScoreChange={onMinScoreChange}
        maxScore={filters.maxScore}
        onMaxScoreChange={onMaxScoreChange}
        status={filters.status}
        onStatusChange={onStatusChange}
        location={filters.location}
        onLocationChange={onLocationChange}
        remote={filters.remote}
        onRemoteChange={onRemoteChange}
        employmentType={filters.employmentType}
        onEmploymentTypeChange={onEmploymentTypeChange}
        sourceId={filters.sourceId}
        onSourceIdChange={onSourceIdChange}
        dateFoundFrom={filters.dateFoundFrom}
        onDateFoundFromChange={onDateFoundFromChange}
        dateFoundTo={filters.dateFoundTo}
        onDateFoundToChange={onDateFoundToChange}
        hasApplication={filters.hasApplication}
        onHasApplicationChange={onHasApplicationChange}
        sortBy={filters.sortBy}
        onSortByChange={onSortByChange}
        sortDir={filters.sortDir}
        onSortDirChange={onSortDirChange}
        sources={sources}
        employmentTypes={employmentTypes}
        locations={locations}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={onClearFilters}
        starting={starting}
        onStartDiscovery={onStartDiscovery}
        runStatus={runStatus}
        activeRunId={activeRunId}
        onStartDiscoveryClick={onStartDiscoveryClick}
      />

      {/* Jobs Table */}
      <div className="rounded-lg border border-border bg-surface overflow-hidden">
        {loading ? (
          <div className="p-8">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex gap-4 p-4 border-b border-border animate-pulse">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
        ) : jobs.length === 0 ? (
          <EmptyState
            title="No jobs found"
            description="Adjust your filters or run discovery to find jobs."
          />
        ) : (
          <DataTable<JobListingItem>
            columns={columns}
            data={jobs}
            totalCount={totalCount}
            pageSize={pageSize}
            pageIndex={pageIndex}
            sortBy={sortBy}
            filters={{
              ...(filters.status && { status: filters.status }),
            }}
            loading={loading}
            rowKey="id"
            onPageChange={setPageIndex}
            onPageSizeChange={setPageSize}
            onSortChange={v => {
                if (v) setFilters(f => ({ ...f, sortBy: v.key, sortDir: v.direction }));
              }}
              onFilterChange={(newFilters) => setFilters(f => ({ ...f, ...newFilters }))}
            onRowClick={row => window.open(row.sourceUrl, "_blank")}
            selectable={false}
          />
        )}
      </div>
    </div>
  );
}