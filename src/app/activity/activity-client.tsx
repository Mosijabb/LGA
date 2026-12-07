"use client";

import { useState, useCallback, useMemo, useEffect } from "react";
import { FilterX, Download, ChevronDown, ChevronUp, FileText, Bot, Briefcase, TrendingUp } from "lucide-react";
import Link from "next/link";

import { DataTable } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { FitMeter } from "@/components/ui/fit-meter";
import { FilterBar, FilterField, FilterSearch, FilterSelect } from "@/components/ui/filter-controls";
import { EmptyState } from "@/components/feedback/empty-state";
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
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [_error, setError] = useState<string | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(50);
  const [totalCount, setTotalCount] = useState(0);
  const [filters, setFilters] = useState({
    search: "",
    type: "",
    status: "",
    dateFrom: "",
    dateTo: "",
    jobTitle: "",
    company: "",
  });
  const [sortBy, setSortBy] = useState<{ key: string; direction: "asc" | "desc" } | null>({ key: "timestamp", direction: "desc" });
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchActivities = useCallback(async (resetPage = false) => {
    setLoading(true);
    setError(null);
    if (resetPage) setPageIndex(0);
    try {
      const params = new URLSearchParams();
      if (filters.search) params.set("q", filters.search);
      if (filters.type) params.set("type", filters.type);
      if (filters.status) params.set("status", filters.status);
      if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
      if (filters.dateTo) params.set("dateTo", filters.dateTo);
      if (filters.jobTitle) params.set("jobTitle", filters.jobTitle);
      if (filters.company) params.set("company", filters.company);
      params.set("limit", String(pageSize));
      params.set("offset", String(pageIndex * pageSize));
      params.set("sortBy", sortBy?.key || "timestamp");
      params.set("sortDir", sortBy?.direction || "desc");

      const res = await fetch(`/api/activity?${params.toString()}`);
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.data) throw new Error(body?.error?.message || "Failed to fetch activity");
      setActivities(body.data.activities);
      setTotalCount(body.data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch activity");
      setActivities([]);
    } finally {
      setLoading(false);
    }
  }, [filters, pageIndex, pageSize, sortBy]);

  useEffect(() => {
    fetchActivities(true);
  }, [fetchActivities]);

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
      enableFiltering: true,
      filterOptions: ACTIVITY_TYPES.map(t => ({ value: t.value, label: t.label })),
      minWidth: "120px",
    },
    {
      accessorKey: "title",
      header: "What happened",
      cell: (_: unknown, row: ActivityItem) => (
        <div className="max-w-[300px]">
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
      enableFiltering: true,
      minWidth: "180px",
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
      enableFiltering: true,
      filterOptions: STATUS_OPTIONS.map(s => ({ value: s.value, label: s.label })),
      minWidth: "140px",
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
      accessorKey: "nextAction",
      header: "Next action",
      cell: (_: unknown, row: ActivityItem) => (
        <span className="block max-w-[200px] truncate text-[12.5px] text-muted-foreground">
          {row.nextAction || "No action needed"}
        </span>
      ),
      minWidth: "200px",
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
        description="Full AI activity log. Filter by type, job, status, date."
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

      {!loading && activities.length === 0 ? (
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
          onRowClick={(row) => window.location.href = row.href}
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