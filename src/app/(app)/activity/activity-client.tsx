"use client";

import { useState, useCallback, useMemo, useEffect } from "react";
import { FilterX, Download, ChevronDown, ChevronUp, FileText, Bot, Briefcase, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { DataTable } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { FitMeter } from "@/components/ui/fit-meter";
import { FilterBar, FilterField, FilterSearch, FilterSelect } from "@/components/ui/filter-controls";
import { EmptyState } from "@/components/feedback/empty-state";
import { useDebounce } from "@/hooks/useDebounce";
import { formatDateTime } from "@/lib/utils";
import { toast } from "@/lib/feedback/toast";
import { Header } from "@/components/layout/header";

export interface ActivityItem {
  id: string;
  type: "application" | "document" | "match" | "automation";
  title: string;
  description: string;
  timestamp: string;
  href: string;
  jobTitle: string;
  company: string;
  location?: string;
  status?: string;
  fitScore?: number;
  nextAction?: string;
  technical?: Record<string, unknown>;
}

export interface ActivityClientProps {
  workspaceId: string;
}

const ACTIVITY_TYPES = [
  { value: "", label: "All types" },
  { value: "application", label: "Applications" },
  { value: "document", label: "Documents" },
  { value: "match", label: "Matches" },
  { value: "automation", label: "Automation" },
] as const;

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "DISCOVERED", label: "Discovered" },
  { value: "AWAITING_ASSESSMENT", label: "Awaiting Assessment" },
  { value: "ASSESSED", label: "Assessed" },
  { value: "SHORTLISTED", label: "Shortlisted" },
  { value: "PREPARING_APPLICATION", label: "Preparing Application" },
  { value: "AWAITING_APPROVAL", label: "Awaiting Approval" },
  { value: "READY_TO_APPLY", label: "Ready to Apply" },
  { value: "APPLIED", label: "Applied" },
  { value: "INTERVIEW", label: "Interview" },
  { value: "OFFER", label: "Offer" },
  { value: "REJECTED", label: "Rejected" },
  { value: "WITHDRAWN", label: "Withdrawn" },
  { value: "ARCHIVED", label: "Archived" },
] as const;

export function ActivityClient({ workspaceId: _workspaceId }: ActivityClientProps) {
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSizeRaw] = useState(50);
  const [filters, setFiltersRaw] = useState({
    search: "",
    type: "",
    status: "",
    dateFrom: "",
    dateTo: "",
    jobTitle: "",
    company: "",
  });
  const [sortBy, setSortByRaw] = useState<{ key: string; direction: "asc" | "desc" } | null>({ key: "timestamp", direction: "desc" });
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const router = useRouter();

  // Filter, sort or page-size changes start again from the first page.
  const setFilters = useCallback((update: React.SetStateAction<typeof filters>) => {
    setFiltersRaw(update);
    setPageIndex(0);
  }, []);
  const setSortBy = useCallback((next: { key: string; direction: "asc" | "desc" } | null) => {
    setSortByRaw(next);
    setPageIndex(0);
  }, []);
  const setPageSize = useCallback((size: number) => {
    setPageSizeRaw(size);
    setPageIndex(0);
  }, []);

  // Free-text filters wait for a short pause in typing before querying.
  const search = useDebounce(filters.search, 300);
  const jobTitle = useDebounce(filters.jobTitle, 300);
  const company = useDebounce(filters.company, 300);

  const requestUrl = useMemo(() => {
    const params = new URLSearchParams();
    if (search) params.set("q", search);
    if (filters.type) params.set("type", String(filters.type));
    if (filters.status) params.set("status", String(filters.status));
    if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
    if (filters.dateTo) params.set("dateTo", filters.dateTo);
    if (jobTitle) params.set("jobTitle", jobTitle);
    if (company) params.set("company", company);
    params.set("limit", String(pageSize));
    params.set("offset", String(pageIndex * pageSize));
    params.set("sortBy", sortBy?.key || "timestamp");
    params.set("sortDir", sortBy?.direction || "desc");
    return `/api/activity?${params.toString()}`;
  }, [search, jobTitle, company, filters.type, filters.status, filters.dateFrom, filters.dateTo, pageIndex, pageSize, sortBy]);

  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<{
    url: string;
    reload: number;
    activities: ActivityItem[];
    total: number;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(requestUrl, { signal: controller.signal })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.data) throw new Error(body?.error?.message || "Could not load activity.");
        setResult({ url: requestUrl, reload: reloadKey, activities: body.data.activities, total: body.data.total ?? 0, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setResult({
          url: requestUrl,
          reload: reloadKey,
          activities: [],
          total: 0,
          error: err instanceof Error ? err.message : "Could not load activity.",
        });
      });
    return () => controller.abort();
  }, [requestUrl, reloadKey]);

  const loading = !result || result.url !== requestUrl || result.reload !== reloadKey;
  const activities = useMemo(() => result?.activities ?? [], [result]);
  const totalCount = result?.total ?? 0;
  const loadError = loading ? null : (result?.error ?? null);

  const columns = useMemo(() => [
    {
      accessorKey: "timestamp",
      header: "When",
      cell: (_: unknown, row: ActivityItem) => (
        <time className="whitespace-nowrap text-[13px] tabular-nums text-text-2" dateTime={row.timestamp}>
          {formatDateTime(row.timestamp)}
        </time>
      ),
      enableSorting: true,      minWidth: "160px",
    },
    {
      accessorKey: "type",
      header: "Type",
      cell: (_: unknown, row: ActivityItem) => {
        const icons = {
          application: <Briefcase className="size-4" />,
          document: <FileText className="size-4" />,
          match: <TrendingUp className="size-4" />,
          automation: <Bot className="size-4" />,
        };
        return (
          <div className="flex items-center gap-2 text-[13px] text-text-2">
            <span className="grid size-7 flex-none place-items-center rounded-[7px] bg-primary-soft text-primary" aria-hidden>
              {icons[row.type]}
            </span>
            <span className="capitalize">{row.type}</span>
          </div>
        );
      },
      minWidth: "120px",
      className: "hidden sm:table-cell",
      headerClassName: "hidden sm:table-cell",
    },
    {
      accessorKey: "title",
      header: "What happened",
      cell: (_: unknown, row: ActivityItem) => (
        <div className="max-w-[420px]">
          <p className="truncate font-[580] text-foreground">{row.title}</p>
          <p className="truncate text-[12.5px] text-muted-foreground">{row.description}</p>
        </div>
      ),
      enableSorting: true,
      minWidth: "250px",
    },
    {
      accessorKey: "jobTitle",
      header: "Job",
      cell: (_: unknown, row: ActivityItem) => (
        <div className="max-w-[200px]">
          <p className="truncate font-medium text-foreground">{row.jobTitle}</p>
          <p className="truncate text-[12.5px] text-muted-foreground">{row.company}{row.location ? ` \u00b7 ${row.location}` : ""}</p>
        </div>
      ),
      enableSorting: true,
      minWidth: "180px",
      // "What happened" already names the role; the extra column only fits on wide screens.
      className: "hidden 2xl:table-cell",
      headerClassName: "hidden 2xl:table-cell",
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: (_: unknown, row: ActivityItem) => (
        row.status ? (
          <Badge variant={getStatusVariant(row.status)}>
            <i aria-hidden className="size-1.5 rounded-full bg-current" />
            {humanize(row.status)}
          </Badge>
        ) : (
          <span className="text-muted-foreground">—</span>
        )
      ),
      enableSorting: true,
      minWidth: "140px",
      className: "hidden md:table-cell",
      headerClassName: "hidden md:table-cell",
    },
    {
      accessorKey: "fitScore",
      header: "Fit",
      cell: (_: unknown, row: ActivityItem) => (
        row.fitScore !== undefined && row.fitScore !== null ? (
          <FitMeter score={row.fitScore} className="min-w-[70px]" />
        ) : <span className="text-muted-foreground">—</span>
      ),
      enableSorting: true,
      minWidth: "80px",
    },
    {
      accessorKey: "actions",
      header: "Actions",
      cell: (_: unknown, row: ActivityItem) => (
        <div className="flex items-center gap-1">
          <Link href={row.href} onClick={(e) => e.stopPropagation()} className="text-[13px] font-medium text-primary hover:underline">
            View
          </Link>
          {row.technical && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setExpandedId((current) => (current === row.id ? null : row.id));
              }}
              className="rounded-[4px] p-1 text-muted-foreground hover:bg-sunken hover:text-foreground"
              aria-label={expandedId === row.id ? "Hide technical details" : "Show technical details"}
            >
              {expandedId === row.id ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            </button>
          )}
        </div>
      ),
      minWidth: "80px",
    },
  ], [expandedId]);

  const hasFilters = Object.values(filters).some((v) => v);

  return (
    <div>
      <Header
        title="Activity"
        description="Every assessment, stage change, document and automation run. Filter by type, job, status or date."
        actions={
          <Button variant="default" onClick={exportCSV}>
            <Download className="size-4" aria-hidden /> Export CSV
          </Button>
        }
      />

      <FilterBar label="Filter activity">
        <FilterSearch
          id="activity-search"
          label="Search activity"
          placeholder="Search activity"
          value={filters.search}
          onChange={(v) => setFilters((f) => ({ ...f, search: v }))}
          className="sm:w-52"
        />
        <FilterSelect
          id="activity-type"
          label="Type"
          value={filters.type}
          onChange={(v) => setFilters((f) => ({ ...f, type: v }))}
          options={ACTIVITY_TYPES}
        />
        <FilterSelect
          id="activity-status"
          label="Status"
          value={filters.status}
          onChange={(v) => setFilters((f) => ({ ...f, status: v }))}
          options={STATUS_OPTIONS}
        />
        <FilterField
          id="activity-job"
          label="Job"
          type="text"
          placeholder="Any title"
          value={filters.jobTitle}
          onChange={(e) => setFilters((f) => ({ ...f, jobTitle: e.target.value }))}
          className="w-28"
        />
        <FilterField
          id="activity-company"
          label="Company"
          type="text"
          placeholder="Any company"
          value={filters.company}
          onChange={(e) => setFilters((f) => ({ ...f, company: e.target.value }))}
          className="w-28"
        />
        <FilterField
          id="activity-date-from"
          label="From"
          type="date"
          value={filters.dateFrom}
          onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value }))}
        />
        <FilterField
          id="activity-date-to"
          label="To"
          type="date"
          value={filters.dateTo}
          onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value }))}
        />
        {hasFilters ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setFilters({ search: "", type: "", status: "", dateFrom: "", dateTo: "", jobTitle: "", company: "" })}
          >
            <FilterX className="size-3.5" aria-hidden /> Clear filters
          </Button>
        ) : null}
        {!loading ? (
          <span className="ml-auto text-[13px] tabular-nums text-muted-foreground" aria-live="polite">
            {totalCount} {totalCount === 1 ? "event" : "events"}
          </span>
        ) : null}
      </FilterBar>

      {loadError ? (
        <Card>
          <EmptyState
            role="alert"
            title="Activity could not be loaded"
            description={loadError}
            action={
              <Button variant="default" onClick={() => setReloadKey((k) => k + 1)}>
                Try again
              </Button>
            }
          />
        </Card>
      ) : !loading && activities.length === 0 ? (
        <Card>
          <EmptyState
            title="No activity found"
            description="Adjust your filters or run discovery to see activity."
          />
        </Card>
      ) : (
        <DataTable<ActivityItem>
          columns={columns}
          data={activities}
          totalCount={totalCount}
          pageSize={pageSize}
          pageIndex={pageIndex}
          sortBy={sortBy}
          filters={{
            ...(filters.type && { type: filters.type }),
          }}
          loading={loading}
          rowKey="id"
          onPageChange={setPageIndex}
          onPageSizeChange={setPageSize}
          onSortChange={setSortBy}
          onFilterChange={(newFilters) => setFilters((prev) => ({ ...prev, ...newFilters } as typeof prev))}
          onRowClick={(row) => router.push(row.href)}
          selectable={false}
        />
      )}

      {/* Expanded technical details */}
      {expandedId ? (
        <Card className="mt-3 overflow-hidden" id={`expand-${expandedId}`}>
          <div className="flex items-center justify-between border-b border-line-soft px-4 py-3">
            <h2 className="text-[14px] font-[620] text-foreground">Technical details</h2>
            <button
              type="button"
              onClick={() => setExpandedId(null)}
              className="text-[13px] font-medium text-primary hover:underline"
            >
              Hide
            </button>
          </div>
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap bg-background p-4 font-mono text-xs">
            {JSON.stringify(activities.find(a => a.id === expandedId)?.technical, null, 2)}
          </pre>
        </Card>
      ) : null}
    </div>
  );
}

function humanize(value: string): string {
  const s = value.replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function getStatusVariant(status?: string) {
  if (!status) return "neutral";
  const s = status.toUpperCase();
  if (["OFFER", "READY_TO_APPLY", "SHORTLISTED", "ASSESSED", "SUCCEEDED", "COMPLETED"].includes(s)) return "success";
  if (["AWAITING_ASSESSMENT", "AWAITING_APPROVAL", "PREPARING_APPLICATION", "INTERVIEW", "RUNNING", "PENDING", "QUEUED"].includes(s)) return "warning";
  if (["REJECTED", "WITHDRAWN", "FAILED", "ARCHIVED", "CANCELLED"].includes(s)) return "danger";
  if (["APPLIED", "DISCOVERED", "INTERVIEWING", "RUNNING"].includes(s)) return "primary";
  return "neutral";
}

async function exportCSV() {
  toast.info("CSV export coming soon");
}