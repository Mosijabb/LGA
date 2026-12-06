"use client";

import { useState, useCallback, useMemo, useEffect } from "react";
import { Search, FilterX, Download, ChevronDown, ChevronUp, FileText, Bot, Briefcase, TrendingUp } from "lucide-react";
import Link from "next/link";

import { DataTable } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/feedback/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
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
        <time className="text-sm font-mono tabular-nums text-foreground" dateTime={row.timestamp}>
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
          <div className="flex items-center gap-2">
            {icons[row.type]} <span className="capitalize">{row.type}</span>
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
          <p className="font-medium text-foreground truncate">{row.title}</p>
          <p className="text-xs text-muted-foreground truncate">{row.description}</p>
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
          <p className="font-medium text-foreground truncate">{row.jobTitle}</p>
          <p className="text-xs text-muted-foreground truncate">{row.company}{row.location ? ` \u00b7 ${row.location}` : ""}</p>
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
        <Badge variant={getStatusVariant(row.status)} className="text-xs">
          {row.status?.replace(/_/g, " ") || "\u2014"}
        </Badge>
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
          <span className="inline-flex items-center gap-1 font-mono tabular-nums font-medium">
            <span className={`text-${getScoreColor(row.fitScore)}`}>{row.fitScore}</span>
            <span className="text-muted-foreground">/ 100</span>
          </span>
        ) : <span className="text-muted-foreground">\u2014</span>
      ),
      enableSorting: true,
      minWidth: "80px",
    },
    {
      accessorKey: "nextAction",
      header: "Next action",
      cell: (_: unknown, row: ActivityItem) => (
        <span className="text-sm text-muted-foreground max-w-[200px] truncate block">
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
          <Link href={row.href} className="text-primary hover:underline text-sm">
            View
          </Link>
          {row.technical && (
            <button
              type="button"
              onClick={() => setExpandedId(expandedId === row.id ? null : row.id)}
              className="text-muted-foreground hover:text-foreground p-1"
              aria-label={expandedId === row.id ? "Hide technical details" : "Show technical details"}
            >
              {expandedId === row.id ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            </button>
          )}
        </div>
      ),
      minWidth: "80px",
    },
  ], [pageSize]);

  return (
    <div className="space-y-6">
      <Header
        title="Activity"
        description="Full AI activity log. Filter by type, job, status, date."
      />

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3 p-3 rounded-md border border-border bg-surface">
        <div className="min-w-[200px] flex-1 space-y-1.5">
          <label htmlFor="activity-search" className="text-xs font-medium text-muted-foreground">Search</label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              id="activity-search"
              type="search"
              placeholder="Search activity..."
              value={filters.search}
              onChange={(e) => setFilters(f => ({ ...f, search: e.target.value }))}
              className="pl-9 h-9"
            />
          </div>
        </div>

        <div className="min-w-[140px] space-y-1.5">
          <label htmlFor="activity-type" className="text-xs font-medium text-muted-foreground">Type</label>
          <Select value={filters.type} onValueChange={v => setFilters(f => ({ ...f, type: v }))}>
            <SelectTrigger id="activity-type" className="h-9">
              <SelectValue placeholder="All types" />
            </SelectTrigger>
            <SelectContent>
              {ACTIVITY_TYPES.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="min-w-[140px] space-y-1.5">
          <label htmlFor="activity-status" className="text-xs font-medium text-muted-foreground">Status</label>
          <Select value={filters.status} onValueChange={v => setFilters(f => ({ ...f, status: v }))}>
            <SelectTrigger id="activity-status" className="h-9">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="min-w-[140px] space-y-1.5">
          <label htmlFor="activity-job" className="text-xs font-medium text-muted-foreground">Job title</label>
          <Input
            id="activity-job"
            type="text"
            placeholder="Job title..."
            value={filters.jobTitle}
            onChange={(e) => setFilters(f => ({ ...f, jobTitle: e.target.value }))}
            className="h-9"
          />
        </div>

        <div className="min-w-[140px] space-y-1.5">
          <label htmlFor="activity-company" className="text-xs font-medium text-muted-foreground">Company</label>
          <Input
            id="activity-company"
            type="text"
            placeholder="Company..."
            value={filters.company}
            onChange={(e) => setFilters(f => ({ ...f, company: e.target.value }))}
            className="h-9"
          />
        </div>

        <div className="min-w-[140px] space-y-1.5">
          <label htmlFor="activity-date-from" className="text-xs font-medium text-muted-foreground">From</label>
          <Input
            id="activity-date-from"
            type="date"
            value={filters.dateFrom}
            onChange={(e) => setFilters(f => ({ ...f, dateFrom: e.target.value }))}
            className="h-9"
          />
        </div>

        <div className="min-w-[140px] space-y-1.5">
          <label htmlFor="activity-date-to" className="text-xs font-medium text-muted-foreground">To</label>
          <Input
            id="activity-date-to"
            type="date"
            value={filters.dateTo}
            onChange={(e) => setFilters(f => ({ ...f, dateTo: e.target.value }))}
            className="h-9"
          />
        </div>

        {Object.values(filters).some(v => v) && (
          <Button variant="ghost" size="sm" onClick={() => setFilters({ search: "", type: "", status: "", dateFrom: "", dateTo: "", jobTitle: "", company: "" })} className="ml-auto">
            <FilterX className="size-3.5 mr-1.5" /> Clear filters
          </Button>
        )}

        <Button variant="outline" size="sm" onClick={exportCSV} className="ml-auto">
          <Download className="size-3.5 mr-1.5" /> Export CSV
        </Button>
      </div>

      {/* Activity Table */}
      <div className="rounded-lg border border-border bg-surface overflow-hidden">
        {loading ? (
          <div className="p-8">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex gap-4 p-4 border-b border-border animate-pulse">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-32" />
              </div>
            ))}
          </div>
        ) : activities.length === 0 ? (
          <EmptyState
            title="No activity found"
            description="Adjust your filters or run discovery to see activity."
          />
        ) : (
          <>            <DataTable<ActivityItem>
              columns={columns}
              data={activities}
              totalCount={totalCount}
              pageSize={pageSize}
              pageIndex={pageIndex}
              sortBy={sortBy}
              filters={{
                ...(filters.type && { type: filters.type })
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
          </>
        )}

        {/* Expanded technical details */}
        {expandedId && (
          <div className="border-t border-border bg-surface-secondary p-4" id={`expand-${expandedId}`}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-muted-foreground">Technical details</span>
              <button
                type="button"
                onClick={() => setExpandedId(null)}
                className="text-xs text-primary hover:underline"
              >
                Hide
              </button>
            </div>
            <pre className="max-h-64 overflow-auto text-xs font-mono bg-background p-3 rounded border border-border whitespace-pre-wrap">
              {JSON.stringify(activities.find(a => a.id === expandedId)?.technical, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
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

function getScoreColor(score: number) {
  if (score >= 90) return "success";
  if (score >= 75) return "primary";
  if (score >= 50) return "warning";
  return "danger";
}

async function exportCSV() {
  toast.info("CSV export coming soon");
}