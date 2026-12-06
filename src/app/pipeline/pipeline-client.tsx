"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Briefcase, LayoutGrid, List, Search } from "lucide-react";

import { Header } from "@/components/layout/header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FitMeter } from "@/components/ui/fit-meter";
import { EmptyState } from "@/components/feedback/empty-state";
import { Input } from "@/components/ui/input";
import { toast } from "@/lib/feedback/toast";
import { cn } from "@/lib/utils";

import { APPLICATION_STATUSES, statusLabel } from "@/app/applications/status";
import dynamic from "next/dynamic";

// The side panel is only rendered once a row is selected, so it is code-split
// out of the route's first-load bundle.
const ApplicationSidePanel = dynamic(
  () => import("@/features/applications/ApplicationSidePanel").then((m) => m.ApplicationSidePanel),
  { ssr: false, loading: () => null }
);
import {
  DEFAULT_FILTERS,
  PIPELINE_STAGES,
  STATUS_TONE,
  applyPipelineFilters,
  countByStage,
  nextActionFor,
  type PipelineFilters,
  type PipelineRow,
  type SortKey,
} from "@/features/applications/pipeline";

export type PipelineRowView = PipelineRow & { jobId: string };

export interface PipelineClientProps {
  initialApplications: PipelineRowView[];
  minFitScore: number;
}

type ViewMode = "board" | "table";

const SORT_OPTIONS: Array<{ id: SortKey; label: string }> = [
  { id: "updated", label: "Recently updated" },
  { id: "fit", label: "Fit score" },
  { id: "company", label: "Company" },
  { id: "title", label: "Role" },
];

const FIT_OPTIONS: Array<{ id: string; label: string; value: number | null }> = [
  { id: "any", label: "Any fit", value: null },
  { id: "60", label: "Fit 60+", value: 60 },
  { id: "75", label: "Fit 75+", value: 75 },
  { id: "90", label: "Fit 90+", value: 90 },
];

function stageFromUrl(): string | null {
  const stage = new URLSearchParams(window.location.search).get("stage");
  return stage !== null && APPLICATION_STATUSES.some((s) => s.id === stage) ? stage : null;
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
  const id = "filter-" + label.toLowerCase();
  return (
    <label htmlFor={id} className="sr-only">
      {label}
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        )}
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

const subscribeToUrl = (onChange: () => void) => {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

export function PipelineClient({ initialApplications, minFitScore }: PipelineClientProps) {
  const [applications, setApplications] = useState<PipelineRowView[]>(initialApplications);
  const urlStage = useSyncExternalStore(subscribeToUrl, stageFromUrl, () => null);
  const [filterOverrides, setFilters] = useState<Partial<PipelineFilters>>({});
  const filters: PipelineFilters = useMemo(
    () => ({ ...DEFAULT_FILTERS, ...(urlStage ? { status: urlStage } : {}), ...filterOverrides }),
    [urlStage, filterOverrides]
  );
  const [sort, setSort] = useState<SortKey>("updated");
  const [view, setView] = useState<ViewMode>("board");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const visible = useMemo(() => applyPipelineFilters(applications, filters, sort), [applications, filters, sort]);
  const counts = useMemo(() => countByStage(applications), [applications]);
  const selected = applications.find((a) => a.id === selectedId) ?? null;

  function patchFilters(patch: Partial<PipelineFilters>) {
    setFilters((current) => ({ ...current, ...patch }));
  }

  function resetFilters() {
    setFilters({ search: "", status: "ALL", minFit: null, documents: "ALL" });
  }

  async function changeStatus(app: PipelineRowView, status: string) {
    if (status === app.status) return;
    setBusyId(app.id);
    try {
      const res = await fetch("/api/applications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId: app.id, status }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message ?? "Failed to update status.");
      setApplications((prev) =>
        prev.map((a) => (a.id === app.id ? { ...a, status, updatedAt: new Date().toISOString() } : a))
      );
      toast.success("Moved to " + statusLabel(status) + ".");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update status.");
    } finally {
      setBusyId(null);
    }
  }

  const hasFilters =
    filters.search.trim() !== "" || filters.status !== "ALL" || filters.minFit !== null || filters.documents !== "ALL";

  return (
    <div className="space-y-4">
      <Header
        title="Application Pipeline"
        description="Visualize and manage every opportunity through the hiring funnel."
        actions={
          <div className="flex items-center gap-1 rounded-md border border-border bg-surface p-0.5" role="group" aria-label="View">
            <Button
              size="sm"
              variant={view === "table" ? "secondary" : "ghost"}
              aria-pressed={view === "table"}
              onClick={() => setView("table")}
            >
              <List className="size-4" aria-hidden /> Table
            </Button>
            <Button
              size="sm"
              variant={view === "board" ? "secondary" : "ghost"}
              aria-pressed={view === "board"}
              onClick={() => setView("board")}
            >
              <LayoutGrid className="size-4" aria-hidden /> Pipeline
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Filter applications">
        <div className="relative min-w-[14rem] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            aria-label="Search role or company"
            placeholder="Search role or company"
            value={filters.search}
            onChange={(e) => patchFilters({ search: e.target.value })}
            className="h-9 pl-9"
          />
        </div>
        <FilterSelect
          label="Stage"
          value={filters.status}
          onChange={(v) => patchFilters({ status: v })}
          options={[{ id: "ALL", label: "All stages" }, ...APPLICATION_STATUSES.map((s) => ({ id: s.id, label: s.label }))]}
        />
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
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by stage">
        {APPLICATION_STATUSES.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={filters.status === s.id}
            onClick={() => patchFilters({ status: filters.status === s.id ? "ALL" : s.id })}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
              filters.status === s.id
                ? "border-primary/30 bg-primary/10 text-primary"
                : "border-border bg-surface text-muted-foreground hover:text-foreground"
            )}
          >
            {s.label}
            <span className="tabular-nums text-foreground">{counts[s.id] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className={cn("grid gap-4", selected && "lg:grid-cols-[minmax(0,1fr)_22rem]")}>
        <div className="min-w-0">
          {applications.length === 0 ? (
            <EmptyState
              icon={<Briefcase className="size-6" aria-hidden />}
              title="No applications yet"
              description="Discover jobs and assess them. Jobs that meet your fit threshold are prepared automatically and appear as Ready to Apply."
              action={
                <Button asChild variant="outline">
                  <Link href="/discover">Go to Discover Jobs</Link>
                </Button>
              }
            />
          ) : visible.length === 0 ? (
            <EmptyState
              icon={<Search className="size-6" aria-hidden />}
              title="No applications match these filters"
              description="Adjust or clear the filters to see more."
              action={
                <Button variant="outline" onClick={resetFilters}>
                  Clear filters
                </Button>
              }
            />
          ) : view === "table" ? (
            <PipelineTable
              rows={visible}
              selectedId={selectedId}
              busyId={busyId}
              minFitScore={minFitScore}
              onSelect={(row) => setSelectedId(row.id)}
              onStatusChange={changeStatus}
            />
          ) : (
            <PipelineBoard
              rows={visible}
              selectedId={selectedId}
              counts={counts}
              onSelect={(row) => setSelectedId(row.id)}
              onStatusChange={changeStatus}
              busyId={busyId}
            />
          )}
        </div>

        {selected ? (
          <div className="overflow-hidden rounded-[12px] border border-border bg-card shadow-[var(--shadow)] lg:sticky lg:top-20 lg:self-start">
            <ApplicationSidePanel
              key={selected.id}
              row={selected}
              minFitScore={minFitScore}
              busy={busyId === selected.id}
              statusOptions={APPLICATION_STATUSES}
              onClose={() => setSelectedId(null)}
              onStatusChange={(row, status) => changeStatus(row as PipelineRowView, status)}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function PipelineTable({
  rows,
  selectedId,
  busyId,
  minFitScore,
  onSelect,
  onStatusChange,
}: {
  rows: PipelineRowView[];
  selectedId: string | null;
  busyId: string | null;
  minFitScore: number;
  onSelect: (row: PipelineRowView) => void;
  onStatusChange: (row: PipelineRowView, status: string) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-md border border-border bg-surface">
      <table className="w-full min-w-[44rem] text-sm">
        <caption className="sr-only">Applications, {rows.length} shown</caption>
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            <th scope="col" className="px-3 py-2 font-medium">Role</th>
            <th scope="col" className="px-3 py-2 font-medium">Company</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Fit</th>
            <th scope="col" className="px-3 py-2 font-medium">Documents</th>
            <th scope="col" className="px-3 py-2 font-medium">Stage</th>
            <th scope="col" className="px-3 py-2 font-medium">Next action</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Updated</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const active = row.id === selectedId;
            const complete = row.documentKinds.includes("TAILORED_CV") && row.documentKinds.includes("COVER_LETTER");
            return (
              <tr
                key={row.id}
                aria-selected={active}
                className={cn(
                  "border-b border-border last:border-b-0 transition-colors hover:bg-surface-secondary",
                  active && "bg-primary/5"
                )}
              >
                <td className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => onSelect(row)}
                    className="max-w-[18rem] truncate rounded-sm text-left font-medium text-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  >
                    {row.jobTitle}
                  </button>
                </td>
                <td className="px-3 py-2 text-muted-foreground">{row.jobCompany}</td>
                <td className="px-3 py-2">
                  <div className="flex justify-end">
                    <FitMeter score={row.fitScore} />
                  </div>
                </td>
                <td className="px-3 py-2">
                  {complete ? (
                    <Badge variant="success">CV + letter</Badge>
                  ) : row.documentKinds.length > 0 ? (
                    <Badge variant="warning">Partial</Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">None</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  <label className="sr-only" htmlFor={"stage-" + row.id}>
                    Stage for {row.jobTitle}
                  </label>
                  <select
                    id={"stage-" + row.id}
                    value={row.status}
                    disabled={busyId === row.id}
                    onChange={(e) => onStatusChange(row, e.target.value)}
                    className={cn(
                      "h-8 max-w-[11rem] rounded-md border border-border bg-background px-2 text-xs text-foreground",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                      "disabled:cursor-not-allowed disabled:opacity-50"
                    )}
                  >
                    {APPLICATION_STATUSES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="max-w-[16rem] px-3 py-2 text-xs text-muted-foreground">
                  <span className="line-clamp-1">{nextActionFor(row, minFitScore)}</span>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs tabular-nums text-muted-foreground">
                  {new Date(row.updatedAt).toLocaleDateString()}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

}

function PipelineBoard({
  rows,
  selectedId,
  counts,
  onSelect,
  onStatusChange,
  busyId,
}: {
  rows: PipelineRowView[];
  selectedId: string | null;
  counts: Record<string, number>;
  onSelect: (row: PipelineRowView) => void;
  onStatusChange: (row: PipelineRowView, status: string) => void;
  busyId: string | null;
}) {
  return (
    <div className="flex gap-3 overflow-x-auto pb-2" aria-label="Pipeline stages">
      {PIPELINE_STAGES.map((stage) => {
        const stageRows = rows.filter((r) => r.status === stage);
        const tone = STATUS_TONE[stage] ?? "neutral";
        return (
          <section
            key={stage}
            aria-label={statusLabel(stage) + ", " + stageRows.length}
            className="flex w-60 shrink-0 flex-col gap-2 rounded-md bg-surface-secondary p-2"
          >
            <header className="flex items-center justify-between px-1">
              <Badge variant={tone}>{statusLabel(stage)}</Badge>
              <span className="text-xs tabular-nums text-muted-foreground">{counts[stage] ?? 0}</span>
            </header>
            <ul className="flex flex-col gap-1.5 min-h-[200px]">
              {stageRows.map((row) => (
                <li key={row.id}>
                  <div className="relative">
                    <button
                      type="button"
                      aria-pressed={row.id === selectedId}
                      onClick={() => onSelect(row)}
                      className={cn(
                        "w-full rounded-md border border-border bg-surface px-2.5 py-2 text-left transition-colors",
                        "hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                        row.id === selectedId && "border-primary/40 bg-primary/5"
                      )}
                    >
                      <span className="block truncate text-sm font-medium text-foreground">{row.jobTitle}</span>
                      <span className="block truncate text-xs text-muted-foreground">{row.jobCompany}</span>
                      <span className="mt-1 block text-xs tabular-nums text-muted-foreground">
                        <FitMeter score={row.fitScore} />
                      </span>
                    </button>
                    <select
                      value={row.status}
                      onChange={(e) => {
                        e.stopPropagation();
                        onStatusChange(row, e.target.value);
                      }}
                      disabled={busyId === row.id}
                      className="absolute top-2 right-2 h-6 rounded-md border border-border bg-background px-1.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                    >
                      {APPLICATION_STATUSES.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </li>
              ))}
              {stageRows.length === 0 ? (
                <li className="px-1 py-2 text-xs text-muted-foreground">Drop jobs here or change status</li>
              ) : null}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
