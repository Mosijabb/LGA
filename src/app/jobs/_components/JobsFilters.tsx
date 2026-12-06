"use client";

import { Search, FilterX, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface JobsFiltersProps {
  query: string;
  onQueryChange: (q: string) => void;
  minScore: number;
  onMinScoreChange: (v: number) => void;
  maxScore: number;
  onMaxScoreChange: (v: number) => void;
  status: string;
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
  starting: boolean;
  onStartDiscovery: () => void;
  runStatus: { status: string; sources: any[] } | null;
  activeRunId: string | null;
  onStartDiscoveryClick: () => void;
}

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
  starting,
  onStartDiscovery,
  runStatus,
  activeRunId,
  onStartDiscoveryClick,
}: JobsFiltersProps) {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => {}}
            disabled={false}
          >
            <RefreshCw className="size-4 mr-2" /> Refresh
          </Button>
          <Button onClick={onStartDiscoveryClick} loading={starting} disabled={starting}>
            <Zap className="size-4 mr-2" /> Run discovery
          </Button>
        </div>
      </div>

      {runStatus && (
        <div className="rounded-md border border-border bg-surface-secondary p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-foreground">
              Discovery {runStatus.status ? ` · ${runStatus.status.toLowerCase()}` : ""}
            </span>
            {activeRunId && <span className="text-xs text-muted-foreground animate-pulse">live…</span>}
          </div>
          <ul className="mt-2 space-y-1">
            {runStatus.sources.map((s: any) => (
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
      )}

      <div className="flex flex-wrap items-end gap-3 p-3 rounded-md border border-border bg-surface">
        <div className="min-w-[200px] flex-1 space-y-1.5">
          <label htmlFor="jobs-search" className="text-xs font-medium text-muted-foreground">Search</label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              id="jobs-search"
              type="search"
              placeholder="Search role, company, location, source…"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
        </div>

        <div className="min-w-[120px] space-y-1.5">
          <label htmlFor="score-min" className="text-xs font-medium text-muted-foreground">Min score</label>
          <Input
            id="score-min"
            type="number"
            min="0"
            max="100"
            value={minScore}
            onChange={(e) => onMinScoreChange(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
            className="h-9"
            placeholder="0"
          />
        </div>
        <div className="min-w-[120px] space-y-1.5">
          <label htmlFor="score-max" className="text-xs font-medium text-muted-foreground">Max score</label>
          <Input
            id="score-max"
            type="number"
            min="0"
            max="100"
            value={maxScore}
            onChange={(e) => onMaxScoreChange(Math.max(0, Math.min(100, Number(e.target.value) || 100)))}
            className="h-9"
            placeholder="100"
          />
        </div>

        <div className="min-w-[140px] space-y-1.5">
          <label htmlFor="status-filter" className="text-xs font-medium text-muted-foreground">Status</label>
          <Select value={status} onValueChange={onStatusChange}>
            <SelectTrigger id="status-filter" className="h-9">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All statuses</SelectItem>
              <SelectItem value="NEW">New</SelectItem>
              <SelectItem value="READY_TO_APPLY">Ready to apply</SelectItem>
              <SelectItem value="APPLIED">Applied</SelectItem>
              <SelectItem value="SCREENING">Screening</SelectItem>
              <SelectItem value="INTERVIEWING">Interviewing</SelectItem>
              <SelectItem value="OFFER">Offer</SelectItem>
              <SelectItem value="REJECTED">Rejected</SelectItem>
              <SelectItem value="WITHDRAWN">Withdrawn</SelectItem>
              <SelectItem value="ARCHIVED">Archived</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="min-w-[140px] space-y-1.5">
          <label htmlFor="location-filter" className="text-xs font-medium text-muted-foreground">Location</label>
          <Select value={location} onValueChange={onLocationChange}>
            <SelectTrigger id="location-filter" className="h-9">
              <SelectValue placeholder="All locations" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All locations</SelectItem>
              {locations.map((l) => (
                <SelectItem key={l} value={l}>{l}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="min-w-[140px] space-y-1.5">
          <label htmlFor="remote-filter" className="text-xs font-medium text-muted-foreground">Remote</label>
          <Select value={remote} onValueChange={onRemoteChange}>
            <SelectTrigger id="remote-filter" className="h-9">
              <SelectValue placeholder="Any" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">Any</SelectItem>
              <SelectItem value="REMOTE">Remote</SelectItem>
              <SelectItem value="HYBRID">Hybrid</SelectItem>
              <SelectItem value="ON_SITE">On-site</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="min-w-[140px] space-y-1.5">
          <label htmlFor="employment-filter" className="text-xs font-medium text-muted-foreground">Employment</label>
          <Select value={employmentType} onValueChange={onEmploymentTypeChange}>
            <SelectTrigger id="employment-filter" className="h-9">
              <SelectValue placeholder="Any type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">Any type</SelectItem>
              {employmentTypes.map((t) => (
                <SelectItem key={t} value={t}>{t}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="min-w-[140px] space-y-1.5">
          <label htmlFor="source-filter" className="text-xs font-medium text-muted-foreground">Source</label>
          <Select value={sourceId} onValueChange={onSourceIdChange}>
            <SelectTrigger id="source-filter" className="h-9">
              <SelectValue placeholder="All sources" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All sources</SelectItem>
              {sources.map((s) => (
                <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="min-w-[140px] space-y-1.5">
          <label htmlFor="date-from" className="text-xs font-medium text-muted-foreground">Found from</label>
          <Input
            id="date-from"
            type="date"
            value={dateFoundFrom}
            onChange={(e) => onDateFoundFromChange(e.target.value)}
            className="h-9"
          />
        </div>

        <div className="min-w-[140px] space-y-1.5">
          <label htmlFor="date-to" className="text-xs font-medium text-muted-foreground">Found to</label>
          <Input
            id="date-to"
            type="date"
            value={dateFoundTo}
            onChange={(e) => onDateFoundToChange(e.target.value)}
            className="h-9"
          />
        </div>

        <div className="min-w-[140px] space-y-1.5">
          <label htmlFor="has-app" className="text-xs font-medium text-muted-foreground">Application</label>
          <Select value={hasApplication} onValueChange={onHasApplicationChange}>
            <SelectTrigger id="has-app" className="h-9">
              <SelectValue placeholder="Any" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">Any</SelectItem>
              <SelectItem value="true">Has application</SelectItem>
              <SelectItem value="false">No application</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="min-w-[140px] space-y-1.5">
          <label htmlFor="sort-by" className="text-xs font-medium text-muted-foreground">Sort by</label>
          <Select value={sortBy} onValueChange={onSortByChange}>
            <SelectTrigger id="sort-by" className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="score">Match score</SelectItem>
              <SelectItem value="firstSeenAt">Date found</SelectItem>
              <SelectItem value="title">Title</SelectItem>
              <SelectItem value="company">Company</SelectItem>
              <SelectItem value="location">Location</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="min-w-[80px] space-y-1.5">
          <label htmlFor="sort-dir" className="text-xs font-medium text-muted-foreground">Order</label>
          <Select value={sortDir} onValueChange={onSortDirChange}>
            <SelectTrigger id="sort-dir" className="h-9 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="desc">Descending</SelectItem>
              <SelectItem value="asc">Ascending</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={onClearFilters} className="ml-auto">
            <FilterX className="size-3.5 mr-1.5" /> Clear filters
          </Button>
        )}
      </div>
    </>
  );
}
