"use client";

// ---------------------------------------------------------------------------
// Applications workspace: dense pipeline table, board view and side panel
// ---------------------------------------------------------------------------
// One workspace for tracking every opportunity. The table is the default: it is
// dense, filterable and sortable, and a row opens a side panel rather than a new
// page. The board groups the same rows by stage. Status changes go through the
// existing PATCH /api/applications route, so the backend is unchanged.
//
// Visual target: design/reference.html (filter bar, table card with fit meter and
// pill badges, sticky detail panel that becomes a drawer on narrower screens).
import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Briefcase, ChevronDown, LayoutGrid, List, Search } from "lucide-react";

import { Header } from "@/components/layout/header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FitMeter } from "@/components/ui/fit-meter";
import { EmptyState } from "@/components/feedback/empty-state";
import { Input } from "@/components/ui/input";
import { toast } from "@/lib/feedback/toast";
import { cn } from "@/lib/utils";
import { CompanyLogo } from "@/features/applications/company-logo";

import { APPLICATION_STATUSES, statusLabel } from "./status";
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
  type BadgeTone,
  type PipelineFilters,
  type PipelineRow,
  type SortKey,
} from "@/features/applications/pipeline";

export { APPLICATION_STATUSES, statusLabel };

export type ApplicationRowView = PipelineRow & { jobId: string };

export interface ApplicationsClientProps {
  initialApplications: ApplicationRowView[];
  minFitScore: number;
}

type ViewMode = "table" | "board";

const SORT_OPTIONS: Array<{ id: SortKey; label: string }> = [
  { id: "updated", label: "Sort: Recently updated" },
  { id: "fit", label: "Sort: Fit score" },
  { id: "company", label: "Sort: Company" },
  { id: "title", label: "Sort: Role" },
];

const FIT_OPTIONS: Array<{ id: string; label: string; value: number | null }> = [
  { id: "any", label: "Any fit", value: null },
  { id: "60", label: "Fit 60+", value: 60 },
  { id: "75", label: "Fit 75+", value: 75 },
  { id: "90", label: "Fit 90+", value: 90 },
];

/** Pill colours per tone (reference `.pill`), used by the inline stage control. */
const PILL_TONE: Record<BadgeTone, string> = {
  neutral: "bg-sunken text-text-2",
  primary: "bg-primary-soft text-primary",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-destructive-soft text-destructive",
};

/** Read a valid `?stage=` value from the address bar; anything unknown is ignored. */
function stageFromUrl(): string | null {
  const stage = new URLSearchParams(window.location.search).get("stage");
  return stage !== null && APPLICATION_STATUSES.some((s) => s.id === stage) ? stage : null;
}

const subscribeToUrl = (onChange: () => void) => {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
};

export function ApplicationsClient({ initialApplications, minFitScore }: ApplicationsClientProps) {
  const [applications, setApplications] = useState<ApplicationRowView[]>(initialApplications);
  // Deep links from the Overview (e.g. /applications?stage=READY_TO_APPLY) pre-select a
  // stage. The URL is read through `useSyncExternalStore` so the server render (no URL)
  // and the first client render agree; the stage then applies on top of the defaults.
  const urlStage = useSyncExternalStore(subscribeToUrl, stageFromUrl, () => null);
  const [filterOverrides, setFilters] = useState<Partial<PipelineFilters>>({});
  const filters: PipelineFilters = useMemo(
    () => ({ ...DEFAULT_FILTERS, ...(urlStage ? { status: urlStage } : {}), ...filterOverrides }),
    [urlStage, filterOverrides]
  );
  const [sort, setSort] = useState<SortKey>("updated");
  const [view, setView] = useState<ViewMode>("table");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const visible = useMemo(() => applyPipelineFilters(applications, filters, sort), [applications, filters, sort]);
  const counts = useMemo(() => countByStage(applications), [applications]);
  const selected = applications.find((a) => a.id === selectedId) ?? null;

  // Escape closes the detail panel (it is a drawer below the xl breakpoint).
  useEffect(() => {
    if (!selectedId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId]);

  function patchFilters(patch: Partial<PipelineFilters>) {
    setFilters((current) => ({ ...current, ...patch }));
  }

  /** Clear every filter, including the URL-selected stage. */
  function resetFilters() {
    setFilters({ search: "", status: "ALL", minFit: null, documents: "ALL" });
  }

  async function changeStatus(app: ApplicationRowView, status: string) {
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
      toast.success(`Moved to ${statusLabel(status)}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update status.");
    } finally {
      setBusyId(null);
    }
  }

  const hasFilters =
    filters.search.trim() !== "" || filters.status !== "ALL" || filters.minFit !== null || filters.documents !== "ALL";

  // The table always reserves the detail column on wide screens (empty state until a
  // row is picked). The board only gets it once a card is selected.
  const showPanelColumn = view === "table" || selected !== null;

  return (
    <div>
      <Header
        title="Applications"
        description="Track every opportunity from discovery to offer."
        actions={
          <div className="seg" role="group" aria-label="View">
            <button type="button" aria-pressed={view === "table"} onClick={() => setView("table")}>
              <List className="size-4" aria-hidden /> Table
            </button>
            <button type="button" aria-pressed={view === "board"} onClick={() => setView("board")}>
              <LayoutGrid className="size-4" aria-hidden /> Pipeline
            </button>
          </div>
        }
      />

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
        <span className="ml-auto text-[13px] tabular-nums text-muted-foreground" aria-live="polite">
          {visible.length} of {applications.length} applications
        </span>
      </div>

      {/* Stage chips with counts */}
      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter by stage">
        {APPLICATION_STATUSES.map((s) => {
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

      <div
        className={cn(
          "grid items-start gap-3",
          showPanelColumn && "xl:grid-cols-[minmax(0,1fr)_410px]"
        )}
      >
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
            <Card className="px-5 py-12 text-center text-muted-foreground">
              <b className="mb-1 block text-[14.5px] font-semibold text-foreground">No applications match these filters</b>
              Adjust or clear the filters to see more.
              <div className="mt-4">
                <Button variant="default" size="sm" onClick={resetFilters}>
                  Clear filters
                </Button>
              </div>
            </Card>
          ) : view === "table" ? (
            <ApplicationTable
              rows={visible}
              selectedId={selectedId}
              busyId={busyId}
              minFitScore={minFitScore}
              onSelect={(row) => setSelectedId(row.id)}
              onStatusChange={changeStatus}
            />
          ) : (
            <PipelineBoard rows={visible} selectedId={selectedId} onSelect={(row) => setSelectedId(row.id)} />
          )}
        </div>

        {/* Scrim for the drawer below xl */}
        {selected ? (
          <div
            aria-hidden
            className="fixed inset-0 z-40 bg-[rgba(20,23,43,0.38)] xl:hidden"
            onClick={() => setSelectedId(null)}
          />
        ) : null}

        {/* Detail panel: sticky column on xl, slide-in drawer below */}
        <aside
          aria-label="Application details"
          className={cn(
            "overflow-auto overscroll-contain border-border bg-card",
            // drawer (below xl)
            "fixed inset-y-0 right-0 z-50 w-[min(460px,100%)] border-l shadow-[var(--shadow-pop)] transition-transform duration-[250ms] ease-[cubic-bezier(.2,.7,.2,1)]",
            selected ? "translate-x-0" : "translate-x-[102%]",
            // column (xl and up)
            "xl:sticky xl:top-[68px] xl:z-auto xl:max-h-[calc(100vh-84px)] xl:w-auto xl:translate-x-0 xl:rounded-[12px] xl:border xl:shadow-[var(--shadow)] xl:transition-none",
            !showPanelColumn && "xl:hidden"
          )}
        >
          {selected ? (
            <ApplicationSidePanel
              key={selected.id}
              row={selected}
              minFitScore={minFitScore}
              busy={busyId === selected.id}
              statusOptions={APPLICATION_STATUSES}
              onClose={() => setSelectedId(null)}
              onStatusChange={(row, status) => changeStatus(row as ApplicationRowView, status)}
            />
          ) : (
            <div className="px-5 py-12 text-center text-muted-foreground">
              <b className="mb-1 block text-[14.5px] font-semibold text-foreground">No application selected</b>
              Pick a row to see its fit, documents and next action.
            </div>
          )}
        </aside>
      </div>
    </div>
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

function ApplicationTable({
  rows,
  selectedId,
  busyId,
  minFitScore,
  onSelect,
  onStatusChange,
}: {
  rows: ApplicationRowView[];
  selectedId: string | null;
  busyId: string | null;
  minFitScore: number;
  onSelect: (row: ApplicationRowView) => void;
  onStatusChange: (row: ApplicationRowView, status: string) => void;
}) {
  const th = "h-9 whitespace-nowrap border-b border-border bg-muted/40 px-3.5 text-left text-[12.5px] font-[550] text-muted-foreground";
  const td = "h-[58px] border-b border-line-soft px-3.5 align-middle";
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] border-collapse">
          <caption className="sr-only">Applications, {rows.length} shown</caption>
          <thead>
            <tr>
              <th scope="col" className={th}>Role</th>
              <th scope="col" className={th}>Fit</th>
              <th scope="col" className={cn(th, "hidden 2xl:table-cell")}>Location</th>
              <th scope="col" className={th}>Documents</th>
              <th scope="col" className={th}>Stage</th>
              <th scope="col" className={cn(th, "hidden 2xl:table-cell")}>Next action</th>
              <th scope="col" className={cn(th, "text-right")}>Updated</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const active = row.id === selectedId;
              const complete = row.documentKinds.includes("TAILORED_CV") && row.documentKinds.includes("COVER_LETTER");
              const tone = STATUS_TONE[row.status] ?? "neutral";
              return (
                <tr
                  key={row.id}
                  tabIndex={0}
                  aria-selected={active}
                  onClick={() => onSelect(row)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelect(row);
                    }
                  }}
                  className={cn(
                    "cursor-pointer transition-colors duration-[120ms] [&:last-child>td]:border-b-0",
                    "focus-visible:outline-offset-[-2px]",
                    active
                      ? "bg-primary-soft shadow-[inset_3px_0_0_var(--primary)]"
                      : "hover:bg-primary-soft/40"
                  )}
                >
                  <td className={td}>
                    <div className="flex min-w-0 items-center gap-3">
                      <CompanyLogo name={row.jobCompany} />
                      <div className="min-w-0">
                        <div className="max-w-[22rem] truncate font-[580] text-foreground">{row.jobTitle}</div>
                        <div className="truncate text-[12.5px] text-muted-foreground">{row.jobCompany}</div>
                      </div>
                    </div>
                  </td>
                  <td className={td}>
                    <FitMeter score={row.fitScore} className="min-w-[70px]" />
                  </td>
                  <td className={cn(td, "hidden whitespace-nowrap text-[13px] text-text-2 2xl:table-cell")}>
                    {row.jobLocation ?? <span className="text-muted-foreground">Not listed</span>}
                  </td>
                  <td className={td}>
                    {complete ? (
                      <Badge variant="success">CV + letter</Badge>
                    ) : row.documentKinds.length > 0 ? (
                      <Badge variant="warning">Partial</Badge>
                    ) : (
                      <span className="text-[12.5px] text-muted-foreground">None</span>
                    )}
                  </td>
                  <td className={td}>
                    <label className="sr-only" htmlFor={`stage-${row.id}`}>
                      Stage for {row.jobTitle}
                    </label>
                    <span className="relative inline-flex">
                      <select
                        id={`stage-${row.id}`}
                        value={row.status}
                        disabled={busyId === row.id}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                        onChange={(e) => onStatusChange(row, e.target.value)}
                        className={cn(
                          "h-[22px] max-w-[11rem] cursor-pointer appearance-none truncate rounded-full border-0 py-0 pl-2 pr-6 text-[12px] font-[550]",
                          "disabled:cursor-not-allowed disabled:opacity-50",
                          PILL_TONE[tone]
                        )}
                      >
                        {APPLICATION_STATUSES.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        aria-hidden
                        className={cn(
                          "pointer-events-none absolute right-1.5 top-1/2 size-3 -translate-y-1/2",
                          PILL_TONE[tone].split(" ")[1]
                        )}
                      />
                    </span>
                  </td>
                  <td className={cn(td, "hidden max-w-[16rem] text-[12.5px] text-muted-foreground 2xl:table-cell")}>
                    <span className="line-clamp-1">{nextActionFor(row, minFitScore)}</span>
                  </td>
                  <td className={cn(td, "whitespace-nowrap text-right text-[13px] tabular-nums text-muted-foreground")}>
                    {new Date(row.updatedAt).toLocaleDateString()}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function PipelineBoard({
  rows,
  selectedId,
  onSelect,
}: {
  rows: ApplicationRowView[];
  selectedId: string | null;
  onSelect: (row: ApplicationRowView) => void;
}) {
  return (
    <div className="flex items-start gap-3 overflow-x-auto pb-2" aria-label="Pipeline stages">
      {PIPELINE_STAGES.map((stage) => {
        const stageRows = rows.filter((r) => r.status === stage);
        return (
          <section
            key={stage}
            aria-label={`${statusLabel(stage)}, ${stageRows.length}`}
            className="flex min-h-60 w-[228px] shrink-0 flex-col rounded-[12px] bg-sunken p-2"
          >
            <h3 className="flex items-center gap-2 px-1.5 pb-2.5 pt-1.5 text-[13px] font-[620] text-foreground">
              {statusLabel(stage)}
              <span className="font-medium tabular-nums text-muted-foreground">{stageRows.length}</span>
            </h3>
            <ul className="flex flex-col gap-2">
              {stageRows.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    aria-pressed={row.id === selectedId}
                    onClick={() => onSelect(row)}
                    className={cn(
                      "w-full rounded-[8px] border bg-card p-3 text-left shadow-[var(--shadow)] transition-colors",
                      row.id === selectedId
                        ? "border-primary-line shadow-[inset_3px_0_0_var(--primary)]"
                        : "border-border hover:bg-sunken/40"
                    )}
                  >
                    <span className="flex items-start gap-2.5">
                      <CompanyLogo name={row.jobCompany} size="sm" />
                      <span className="min-w-0">
                        <span className="block text-[13.5px] font-[580] leading-[1.35] text-foreground">{row.jobTitle}</span>
                        <span className="block truncate text-[12.5px] text-muted-foreground">{row.jobCompany}</span>
                      </span>
                    </span>
                    <span className="mt-2.5 block">
                      <FitMeter score={row.fitScore} />
                    </span>
                  </button>
                </li>
              ))}
              {stageRows.length === 0 ? (
                <li className="px-2 py-[18px] text-center text-[12.5px] text-muted-foreground">No applications in this stage.</li>
              ) : null}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
