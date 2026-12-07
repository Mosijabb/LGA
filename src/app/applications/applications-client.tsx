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
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { Briefcase, LayoutGrid, List } from "lucide-react";

import { Header } from "@/components/layout/header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/feedback/empty-state";
import { toast } from "@/lib/feedback/toast";
import { DetailAside, DetailPlaceholder, detailGridClass } from "@/components/layout/detail-aside";
import { ApplicationTable } from "@/features/applications/ApplicationTable";
import { PipelineBoard } from "@/features/applications/PipelineBoard";
import { ApplicationsToolbar } from "@/features/applications/ApplicationsToolbar";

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
  applyPipelineFilters,
  countByStage,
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

  const closePanel = useCallback(() => setSelectedId(null), []);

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

      <ApplicationsToolbar
        filters={filters}
        patchFilters={patchFilters}
        resetFilters={resetFilters}
        sort={sort}
        setSort={setSort}
        counts={counts}
        visibleCount={visible.length}
        totalCount={applications.length}
      />

      <div className={detailGridClass(showPanelColumn)}>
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

        <DetailAside
          open={selected !== null}
          onClose={closePanel}
          label="Application details"
          hideColumnWhenClosed={!showPanelColumn}
          placeholder={
            <DetailPlaceholder title="No application selected">
              Pick a row to see its fit, documents and next action.
            </DetailPlaceholder>
          }
        >
          {selected ? (
            <ApplicationSidePanel
              key={selected.id}
              row={selected}
              minFitScore={minFitScore}
              busy={busyId === selected.id}
              statusOptions={APPLICATION_STATUSES}
              onClose={closePanel}
              onStatusChange={(row, status) => changeStatus(row as ApplicationRowView, status)}
            />
          ) : null}
        </DetailAside>
      </div>
    </div>
  );
}
