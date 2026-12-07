"use client";

import { useState } from "react";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, FilterX, Search, SlidersHorizontal } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Values of the JobListingStatus enum, which is what GET /api/jobs filters on. */
export const JOB_STATUS_OPTIONS = [
  { value: "NEW", label: "New" },
  { value: "SEEN", label: "Seen" },
  { value: "INTERESTED", label: "Interested" },
  { value: "IGNORED", label: "Ignored" },
  { value: "ARCHIVED", label: "Archived" },
] as const;

export interface DiscoveryRunStatus {
  status: string;
  sources: Array<{
    sourceId: string;
    status: string;
    providerType: string;
    fetched: number;
    new: number;
    duplicates: number;
  }>;
}

interface JobsFiltersProps {
  query: string;
  onQueryChange: (q: string) => void;
  minScore: number;
  onMinScoreChange: (v: number) => void;
  maxScore: number;
  onMaxScoreChange: (v: number) => void;
  /** A single status, or several when picked in the table's column filter. */
  status: string | string[];
  onStatusChange: (v: string) => void;
  location: string;
  onLocationChange: (v: string) => void;
  remote: string;
  onRemoteChange: (v: string) => void;
  employmentType: string;
  onEmploymentTypeChange: (v: string) => void;
  sourceId: string;
  onSourceIdChange: (v: string) => void;
  dateFoundFrom: string;
  onDateFoundFromChange: (v: string) => void;
  dateFoundTo: string;
  onDateFoundToChange: (v: string) => void;
  hasApplication: string;
  onHasApplicationChange: (v: string) => void;
  sortBy: string;
  onSortByChange: (v: string) => void;
  sortDir: string;
  onSortDirChange: (v: string) => void;
  sources: { id: string; name: string; kind: string }[];
  employmentTypes: string[];
  locations: string[];
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  runStatus: DiscoveryRunStatus | null;
  activeRunId: string | null;
  /** Total matching jobs, shown on the right of the bar. */
  resultCount: number | null;
}

/** Native select styled as the reference `.sel`, with a visually hidden label. */
function Sel({
  id,
  label,
  value,
  onChange,
  children,
  className,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={cn("sel", className)}>
        {children}
      </select>
    </>
  );
}

/** Bordered box with an inline label (reference `.range`). */
function Field({ htmlFor, label, children }: { htmlFor: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex h-[34px] items-center gap-2 rounded-[6px] border border-border bg-card pl-3 pr-1 text-[13.5px] font-medium shadow-[var(--shadow)]">
      <label htmlFor={htmlFor} className="whitespace-nowrap text-text-2">
        {label}
      </label>
      {children}
    </div>
  );
}

const bareInput =
  "h-7 rounded-[4px] border-0 bg-transparent px-1.5 text-[13.5px] font-[650] text-primary tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

export function JobsFilters({
  query,
  onQueryChange,
  minScore,
  onMinScoreChange,
  maxScore,
  onMaxScoreChange,
  status,
  onStatusChange,
  location,
  onLocationChange,
  remote,
  onRemoteChange,
  employmentType,
  onEmploymentTypeChange,
  sourceId,
  onSourceIdChange,
  dateFoundFrom,
  onDateFoundFromChange,
  dateFoundTo,
  onDateFoundToChange,
  hasApplication,
  onHasApplicationChange,
  sortBy,
  onSortByChange,
  sortDir,
  onSortDirChange,
  sources,
  employmentTypes,
  locations,
  hasActiveFilters,
  onClearFilters,
  runStatus,
  activeRunId,
  resultCount,
}: JobsFiltersProps) {
  const secondaryActive = [
    maxScore !== 100,
    employmentType !== "",
    sourceId !== "",
    dateFoundFrom !== "",
    dateFoundTo !== "",
    hasApplication !== "",
  ].filter(Boolean).length;
  const [moreOpen, setMoreOpen] = useState(secondaryActive > 0);
  const showMore = moreOpen;

  // The table's column filter can pick several statuses; the select shows one.
  const statusValue = Array.isArray(status) ? (status.length === 1 ? status[0]! : "") : status;
  const multiStatus = Array.isArray(status) && status.length > 1;

  return (
    <>
      {runStatus ? (
        <Card className="mb-3 px-4 py-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-foreground">
              Discovery{runStatus.status ? ` · ${runStatus.status.toLowerCase()}` : ""}
            </span>
            {activeRunId ? <span className="animate-pulse text-[12.5px] text-muted-foreground">live…</span> : null}
          </div>
          <ul className="mt-2 space-y-1">
            {runStatus.sources.map((s) => (
              <li key={s.sourceId} className="flex items-center gap-2 text-[12.5px]">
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
        </Card>
      ) : null}

      {/* Primary filter row (reference .filters) */}
      <div className="mb-3 flex flex-wrap items-center gap-2" role="toolbar" aria-label="Filter jobs">
        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-[11px] top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <label htmlFor="jobs-search" className="sr-only">
            Search jobs
          </label>
          <Input
            id="jobs-search"
            type="search"
            placeholder="Search role, company, location"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            className="h-[34px] bg-card pl-[34px] text-[13.5px] shadow-[var(--shadow)]"
          />
        </div>

        <Sel id="status-filter" label="Status" value={statusValue} onChange={onStatusChange}>
          <option value="">{multiStatus ? `${status.length} statuses` : "All statuses"}</option>
          {JOB_STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Sel>

        <Sel id="location-filter" label="Location" value={location} onChange={onLocationChange} className="max-w-[14rem]">
          <option value="">All locations</option>
          {locations.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </Sel>

        <Sel id="remote-filter" label="Remote" value={remote} onChange={onRemoteChange}>
          <option value="">Any workplace</option>
          <option value="REMOTE">Remote</option>
          <option value="HYBRID">Hybrid</option>
          <option value="ON_SITE">On-site</option>
        </Sel>

        <Field htmlFor="score-min" label="Min fit">
          <input
            id="score-min"
            type="number"
            min={0}
            max={100}
            value={minScore}
            onChange={(e) => onMinScoreChange(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
            className={cn(bareInput, "w-12")}
          />
        </Field>

        <Sel id="sort-by" label="Sort by" value={sortBy} onChange={onSortByChange}>
          <option value="score">Sort: Match score</option>
          <option value="firstSeenAt">Sort: Date found</option>
          <option value="title">Sort: Title</option>
          <option value="company">Sort: Company</option>
          <option value="location">Sort: Location</option>
        </Sel>
        <Button
          variant="default"
          size="icon"
          onClick={() => onSortDirChange(sortDir === "desc" ? "asc" : "desc")}
          aria-label={sortDir === "desc" ? "Sorted descending, switch to ascending" : "Sorted ascending, switch to descending"}
          title={sortDir === "desc" ? "Descending" : "Ascending"}
        >
          {sortDir === "desc" ? (
            <ArrowDownWideNarrow className="size-4" aria-hidden />
          ) : (
            <ArrowUpNarrowWide className="size-4" aria-hidden />
          )}
        </Button>

        <Button
          variant={showMore ? "secondary" : "ghost"}
          size="sm"
          aria-expanded={showMore}
          aria-controls="jobs-more-filters"
          onClick={() => setMoreOpen((v) => !v)}
        >
          <SlidersHorizontal className="size-3.5" aria-hidden /> More filters
          {secondaryActive > 0 ? <Badge variant="primary">{secondaryActive}</Badge> : null}
        </Button>

        {hasActiveFilters ? (
          <Button variant="ghost" size="sm" onClick={onClearFilters}>
            <FilterX className="size-3.5" aria-hidden /> Clear filters
          </Button>
        ) : null}

        {resultCount !== null ? (
          <span className="ml-auto text-[13px] tabular-nums text-muted-foreground" aria-live="polite">
            {resultCount} {resultCount === 1 ? "job" : "jobs"}
          </span>
        ) : null}
      </div>

      {/* Secondary filters */}
      {showMore ? (
        <div id="jobs-more-filters" className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="More filters">
          <Field htmlFor="score-max" label="Max fit">
            <input
              id="score-max"
              type="number"
              min={0}
              max={100}
              value={maxScore}
              onChange={(e) => onMaxScoreChange(Math.max(0, Math.min(100, Number(e.target.value) || 100)))}
              className={cn(bareInput, "w-12")}
            />
          </Field>

          <Sel id="employment-filter" label="Employment type" value={employmentType} onChange={onEmploymentTypeChange}>
            <option value="">Any type</option>
            {employmentTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Sel>

          <Sel id="source-filter" label="Source" value={sourceId} onChange={onSourceIdChange}>
            <option value="">All sources</option>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Sel>

          <Field htmlFor="date-from" label="Found from">
            <input
              id="date-from"
              type="date"
              value={dateFoundFrom}
              onChange={(e) => onDateFoundFromChange(e.target.value)}
              className={cn(bareInput, "font-medium text-foreground")}
            />
          </Field>

          <Field htmlFor="date-to" label="to">
            <input
              id="date-to"
              type="date"
              value={dateFoundTo}
              onChange={(e) => onDateFoundToChange(e.target.value)}
              className={cn(bareInput, "font-medium text-foreground")}
            />
          </Field>

          <Sel id="has-app" label="Application" value={hasApplication} onChange={onHasApplicationChange}>
            <option value="">With or without application</option>
            <option value="true">Has application</option>
            <option value="false">No application</option>
          </Sel>
        </div>
      ) : null}
    </>
  );
}
