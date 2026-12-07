"use client";

import { useState, useCallback, useMemo, useEffect, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ExternalLink, FilterX, RefreshCw, Zap } from "lucide-react";

import { Header } from "@/components/layout/header";
import { DetailAside, detailGridClass } from "@/components/layout/detail-aside";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FitMeter } from "@/components/ui/fit-meter";
import { EmptyState } from "@/components/feedback/empty-state";
import { useDebounce } from "@/hooks/useDebounce";
import { DataTable } from "@/components/ui/data-table";
import { CompanyLogo } from "@/features/applications/company-logo";
import { STATUS_TONE } from "@/features/applications/pipeline";
import { statusLabel } from "@/app/(app)/applications/status";
import { JobsFilters } from "./_components/JobsFilters";

// Code-split: the panel only loads once a job is selected.
const JobDetailPanel = dynamic(() => import("./_components/JobDetailPanel").then((m) => m.JobDetailPanel), {
  ssr: false,
  loading: () => null,
});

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
  /** Search text from `?q=` (the top bar search). */
  initialQuery?: string;
  sources: { id: string; name: string; kind: string }[];
  employmentTypes: string[];
  locations: string[];
}

/** Pill tone per JobListingStatus. */
function getStatusVariant(status: string): "neutral" | "primary" | "success" | "warning" | "danger" {
  switch (status.toUpperCase()) {
    case "NEW":
      return "primary";
    case "INTERESTED":
      return "success";
    case "IGNORED":
      return "danger";
    default:
      return "neutral";
  }
}

function humanize(value: string): string {
  const s = value.replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Selected job from `?job=<id>` (deep links from Home and Activity). */
function jobFromUrl(): string | null {
  return new URLSearchParams(window.location.search).get("job");
}

const subscribeToUrl = (onChange: () => void) => {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
};

export function JobsClient({ minFitScore, initialQuery = "", sources, employmentTypes, locations }: JobsClientProps) {
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSizeRaw] = useState(50);
  const [reloadKey, setReloadKey] = useState(0);

  // `undefined` means "nothing picked in this session yet": fall back to ?job=.
  const urlJob = useSyncExternalStore(subscribeToUrl, jobFromUrl, () => null);
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const selectedId = picked === undefined ? urlJob : picked;
  const closePanel = useCallback(() => setPicked(null), []);

  const [filters, setFiltersRaw] = useState<{
    query: string;
    minScore: number;
    maxScore: number;
    status: string | string[];
    location: string;
    remote: string;
    employmentType: string;
    sourceId: string;
    dateFoundFrom: string;
    dateFoundTo: string;
    hasApplication: string;
    sortBy: string;
    sortDir: string;
  }>({
    query: initialQuery,
    // Show every job by default (best fit first); the threshold is a filter you opt into.
    minScore: 0,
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

  // Any filter, sort or page-size change starts again from the first page.
  const setFilters = useCallback((update: React.SetStateAction<typeof filters>) => {
    setFiltersRaw(update);
    setPageIndex(0);
  }, []);
  const setPageSize = useCallback((size: number) => {
    setPageSizeRaw(size);
    setPageIndex(0);
  }, []);

  // Typing in the search box waits for a short pause before querying, instead
  // of sending (and aborting) one request per keystroke.
  const debouncedQuery = useDebounce(filters.query, 300);

  const requestUrl = useMemo(() => {
    const params = new URLSearchParams();
    if (debouncedQuery) params.set("q", debouncedQuery);
    // A score bound also excludes unscored jobs, so only send bounds that narrow.
    if (filters.minScore > 0) params.set("minScore", String(filters.minScore));
    if (filters.maxScore < 100) params.set("maxScore", String(filters.maxScore));
    if (filters.status.length > 0) params.set("status", String(filters.status));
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
    return `/api/jobs?${params.toString()}`;
  }, [debouncedQuery, filters, pageIndex, pageSize]);

  // The response is stored with the request it answers; `loading` is derived, so
  // state is only set once a response arrives and stale responses are aborted.
  const [result, setResult] = useState<{
    url: string;
    reload: number;
    jobs: JobListingItem[];
    total: number;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(requestUrl, { signal: controller.signal })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.data) throw new Error(body?.error?.message || "Could not load jobs.");
        setResult({ url: requestUrl, reload: reloadKey, jobs: body.data.jobs, total: body.data.total, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setResult({
          url: requestUrl,
          reload: reloadKey,
          jobs: [],
          total: 0,
          error: err instanceof Error ? err.message : "Could not load jobs.",
        });
      });
    return () => controller.abort();
  }, [requestUrl, reloadKey]);

  const loading = !result || result.url !== requestUrl || result.reload !== reloadKey;
  const jobs = useMemo(() => result?.jobs ?? [], [result]);
  const totalCount = result?.total ?? 0;
  const loadError = loading ? null : (result?.error ?? null);
  const refresh = useCallback(() => setReloadKey((k) => k + 1), []);
  const selectedRow = useMemo(() => jobs.find((j) => j.id === selectedId) ?? null, [jobs, selectedId]);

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
      filters.minScore !== 0 ||
      filters.maxScore !== 100 ||
      filters.status.length > 0 ||
      filters.location ||
      filters.remote ||
      filters.employmentType ||
      filters.sourceId ||
      filters.dateFoundFrom ||
      filters.dateFoundTo ||
      filters.hasApplication
    )
  , [filters]);

  const onClearFilters = () => setFilters({
    query: "",
    minScore: 0,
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


  const sortBy = useMemo(() => ({ key: filters.sortBy, direction: filters.sortDir as "asc" | "desc" }), [filters.sortBy, filters.sortDir]);

  const columns = useMemo(() => [
    {
      accessorKey: "title",
      header: "Role",
      cell: (_value: unknown, row: JobListingItem) => (
        <div className="flex min-w-0 items-center gap-3">
          <CompanyLogo name={row.company} className="hidden sm:grid" />
          <div className="min-w-0">
            <p className="max-w-[46vw] truncate sm:max-w-[22rem] text-[14px] font-[580] text-foreground">{row.title}</p>
            <p className="truncate text-[12.5px] text-muted-foreground">{row.company}</p>
          </div>
        </div>
      ),
      enableSorting: true,
      minWidth: "180px",
    },
    {
      accessorKey: "score",
      header: "Fit",
      cell: (_value: unknown, row: JobListingItem) => <FitMeter score={row.score} className="min-w-[70px]" />,
      enableSorting: true,
      minWidth: "100px",
    },
    {
      accessorKey: "location",
      header: "Location",
      cell: (_value: unknown, row: JobListingItem) => (
        <div className="flex items-center gap-2 whitespace-nowrap text-[13px] text-text-2">
          <span className="max-w-[12rem] truncate">{row.location || "Not listed"}</span>
          {row.isRemote ? <Badge variant="neutral">Remote</Badge> : null}
        </div>
      ),
      enableSorting: true,
      minWidth: "140px",
      className: "hidden 2xl:table-cell",
      headerClassName: "hidden 2xl:table-cell",
    },
    {
      accessorKey: "employmentType",
      header: "Type",
      cell: (_value: unknown, row: JobListingItem) => (
        <span className="whitespace-nowrap text-[13px] text-text-2">{row.employmentType ? humanize(row.employmentType) : "—"}</span>
      ),
      minWidth: "110px",
      className: "hidden 2xl:table-cell",
      headerClassName: "hidden 2xl:table-cell",
    },
    {
      accessorKey: "status",
      header: "Stage",
      // One badge: the application's stage once the job is tracked, else the listing status.
      cell: (_value: unknown, row: JobListingItem) =>
        row.applicationStatus ? (
          <Badge variant={STATUS_TONE[row.applicationStatus] ?? "neutral"}>{statusLabel(row.applicationStatus)}</Badge>
        ) : (
          <Badge variant={getStatusVariant(row.status)}>
            <i aria-hidden className="size-1.5 rounded-full bg-current" />
            {humanize(row.status)}
          </Badge>
        ),
      minWidth: "130px",
      className: "hidden sm:table-cell",
      headerClassName: "hidden sm:table-cell",
    },
    {
      accessorKey: "firstSeenAt",
      header: "Found",
      cell: (_value: unknown, row: JobListingItem) => (
        <time className="whitespace-nowrap text-[13px] tabular-nums text-text-2" dateTime={row.firstSeenAt}>
          {new Date(row.firstSeenAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
        </time>
      ),
      enableSorting: true,
      minWidth: "110px",
      className: "hidden md:table-cell",
      headerClassName: "hidden md:table-cell",
    },
    {
      accessorKey: "source",
      header: "Source",
      cell: (_value: unknown, row: JobListingItem) => (
        <span className="whitespace-nowrap text-[13px] text-muted-foreground">{row.source?.name || "—"}</span>
      ),
      minWidth: "110px",
      className: "hidden 2xl:table-cell",
      headerClassName: "hidden 2xl:table-cell",
    },
    {
      accessorKey: "actions",
      header: "",
      cell: (_value: unknown, row: JobListingItem) => (
        <a
          href={row.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-medium text-primary hover:underline"
          aria-label={`View posting for ${row.title} (opens in a new tab)`}
        >
          View <ExternalLink className="size-3.5" aria-hidden />
        </a>
      ),
      minWidth: "70px",
      className: "hidden sm:table-cell",
      headerClassName: "hidden sm:table-cell",
    },
  ], []);

  return (
    <div>
      <Header
        title="Jobs"
        description="Roles found by discovery, scored against your profile."
        actions={
          <>
            <Button variant="default" onClick={refresh} disabled={loading}>
              <RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} aria-hidden /> Refresh
            </Button>
            <Button asChild>
              <Link href="/discover">
                <Zap className="size-4" aria-hidden /> Run discovery
              </Link>
            </Button>
          </>
        }
      />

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
        resultCount={loading ? null : totalCount}
      />

      {/* The detail column only appears once a job is selected, so the table keeps the full width. */}
      <div className={detailGridClass(selectedId !== null)}>
        <div className="min-w-0">
          {loadError ? (
            <Card>
              <EmptyState
                role="alert"
                title="Jobs could not be loaded"
                description={loadError}
                action={
                  <Button variant="default" onClick={refresh}>
                    <RefreshCw className="size-4" aria-hidden /> Try again
                  </Button>
                }
              />
            </Card>
          ) : !loading && jobs.length === 0 ? (
            <Card>
              <EmptyState
                title="No jobs found"
                description={
                  hasActiveFilters
                    ? "No jobs match these filters."
                    : "Run discovery to find jobs that match your profile."
                }
                action={
                  hasActiveFilters ? (
                    <Button variant="default" onClick={onClearFilters}>
                      <FilterX className="size-4" aria-hidden /> Clear filters
                    </Button>
                  ) : (
                    <Button asChild>
                      <Link href="/discover">
                        <Zap className="size-4" aria-hidden /> Run discovery
                      </Link>
                    </Button>
                  )
                }
              />
            </Card>
          ) : (
            <DataTable<JobListingItem>
              columns={columns}
              data={jobs}
              totalCount={totalCount}
              pageSize={pageSize}
              pageIndex={pageIndex}
              sortBy={sortBy}
              filters={{
                ...(filters.status.length > 0 && { status: filters.status }),
              }}
              loading={loading}
              rowKey="id"
              onPageChange={setPageIndex}
              onPageSizeChange={setPageSize}
              onSortChange={(v) => {
                if (v) setFilters((f) => ({ ...f, sortBy: v.key, sortDir: v.direction }));
              }}
              onFilterChange={(newFilters) => setFilters((f) => ({ ...f, ...newFilters }))}
              onRowClick={(row) => setPicked(row.id)}
              selectedIds={selectedId ? [selectedId] : []}
              selectable={false}
            />
          )}
        </div>

        <DetailAside
          open={selectedId !== null}
          onClose={closePanel}
          label="Job details"
          hideColumnWhenClosed
        >
          {selectedId ? (
            <JobDetailPanel
              key={selectedId}
              jobId={selectedId}
              initial={selectedRow}
              minFitScore={minFitScore}
              onClose={closePanel}
            />
          ) : null}
        </DetailAside>
      </div>
    </div>
  );
}
