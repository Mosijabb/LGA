"use client";

// Reference filter bar for application lists (search, stage, fit, documents,
// sort, clear, count) plus stage chips with counts. Shared by /applications
// and /pipeline; it only renders controls, the caller owns the state.
import { Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { APPLICATION_STATUSES } from "@/app/applications/status";

import type { PipelineFilters, SortKey } from "./pipeline";

export const SORT_OPTIONS: Array<{ id: SortKey; label: string }> = [
  { id: "updated", label: "Sort: Recently updated" },
  { id: "fit", label: "Sort: Fit score" },
  { id: "company", label: "Sort: Company" },
  { id: "title", label: "Sort: Role" },
];

export const FIT_OPTIONS: Array<{ id: string; label: string; value: number | null }> = [
  { id: "any", label: "Any fit", value: null },
  { id: "60", label: "Fit 60+", value: 60 },
  { id: "75", label: "Fit 75+", value: 75 },
  { id: "90", label: "Fit 90+", value: 90 },
];

export function ApplicationsToolbar({
  filters,
  patchFilters,
  resetFilters,
  sort,
  setSort,
  counts,
  visibleCount,
  totalCount,
}: {
  filters: PipelineFilters;
  patchFilters: (patch: Partial<PipelineFilters>) => void;
  resetFilters: () => void;
  sort: SortKey;
  setSort: (sort: SortKey) => void;
  counts: Record<string, number>;
  visibleCount: number;
  totalCount: number;
}) {
  const hasFilters =
    filters.search.trim() !== "" || filters.status !== "ALL" || filters.minFit !== null || filters.documents !== "ALL";

  return (
    <>
      {/* Filter bar */}
      <div className="mb-3 flex flex-wrap items-center gap-2" role="toolbar" aria-label="Filter applications">
        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-[11px] top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            aria-label="Search role or company"
            placeholder="Search role or company"
            value={filters.search}
            onChange={(e) => patchFilters({ search: e.target.value })}
            className="h-[34px] bg-card pl-[34px] text-[13.5px] shadow-[var(--shadow)]"
          />
        </div>
        <FilterSelect
          label="Fit"
          value={filters.minFit === null ? "any" : String(filters.minFit)}
          onChange={(v) => patchFilters({ minFit: FIT_OPTIONS.find((o) => o.id === v)?.value ?? null })}
          options={FIT_OPTIONS.map((o) => ({ id: o.id, label: o.label }))}
        />
        <FilterSelect
          label="Documents"
          value={filters.documents}
          onChange={(v) => patchFilters({ documents: v as PipelineFilters["documents"] })}
          options={[
            { id: "ALL", label: "Any documents" },
            { id: "COMPLETE", label: "CV and letter" },
            { id: "MISSING", label: "Missing documents" },
          ]}
        />
        <FilterSelect
          label="Sort"
          value={sort}
          onChange={(v) => setSort(v as SortKey)}
          options={SORT_OPTIONS.map((o) => ({ id: o.id, label: o.label }))}
        />
        {hasFilters ? (
          <Button size="sm" variant="ghost" onClick={resetFilters}>
            Clear filters
          </Button>
        ) : null}
        <span className="ml-auto text-[13px] tabular-nums text-muted-foreground" aria-live="polite">
          {visibleCount} of {totalCount} applications
        </span>
      </div>

      {/* Stage chips with counts */}
      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter by stage">
        <button
          type="button"
          aria-pressed={filters.status === "ALL"}
          onClick={() => patchFilters({ status: "ALL" })}
          className={cn(
            "inline-flex h-7 items-center gap-1.5 rounded-[6px] border px-2.5 text-[12.5px] font-medium transition-colors",
            filters.status === "ALL"
              ? "border-primary-line bg-primary-soft text-primary"
              : "border-border bg-card text-text-2 hover:bg-sunken"
          )}
        >
          All stages
          <span className={cn("tabular-nums", filters.status === "ALL" ? "text-primary" : "text-muted-foreground")}>
            {totalCount}
          </span>
        </button>
        {APPLICATION_STATUSES.filter((s) => (counts[s.id] ?? 0) > 0 || filters.status === s.id).map((s) => {
          const active = filters.status === s.id;
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={active}
              onClick={() => patchFilters({ status: active ? "ALL" : s.id })}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-[6px] border px-2.5 text-[12.5px] font-medium transition-colors",
                active
                  ? "border-primary-line bg-primary-soft text-primary"
                  : "border-border bg-card text-text-2 hover:bg-sunken"
              )}
            >
              {s.label}
              <span className={cn("tabular-nums", active ? "text-primary" : "text-muted-foreground")}>
                {counts[s.id] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

    </>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ id: string; label: string }>;
}) {
  const id = `filter-${label.toLowerCase()}`;
  return (
    <>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="sel">
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </>
  );
}
