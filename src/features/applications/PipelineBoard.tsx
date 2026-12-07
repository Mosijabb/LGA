"use client";

// Reference-styled pipeline board (`.board`, `.col`, `.pc`). Shared by
// /applications (board view) and /pipeline. Cards select a row; when
// `onStatusChange` is given each card also gets a stage select.
import { useState } from "react";
import { Eye, EyeOff, ListChecks } from "lucide-react";

import { FitMeter } from "@/components/ui/fit-meter";
import { cn } from "@/lib/utils";
import { APPLICATION_STATUSES, statusLabel } from "@/app/(app)/applications/status";

import { CompanyLogo } from "./company-logo";
import { PIPELINE_STAGES, STATUS_TONE, nextActionFor, type PipelineRow } from "./pipeline";

/** Funnel stages that stay visible even when empty, so the board keeps its shape. */
const CORE_STAGES = new Set(["READY_TO_APPLY", "APPLIED", "INTERVIEW", "OFFER"]);

const DOT: Record<string, string> = {
  neutral: "bg-muted-foreground",
  primary: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
};

export function PipelineBoard<T extends PipelineRow>({
  rows,
  selectedId,
  onSelect,
  counts,
  minFitScore,
  onStatusChange,
  busyId = null,
}: {
  rows: T[];
  selectedId: string | null;
  onSelect: (row: T) => void;
  /** Per-stage totals for the column headers; defaults to the visible rows. */
  counts?: Record<string, number>;
  /** When given, cards show the next action line. */
  minFitScore?: number;
  /** When given, cards get a stage select. */
  onStatusChange?: (row: T, status: string) => void;
  busyId?: string | null;
}) {
  const [showEmpty, setShowEmpty] = useState(false);
  const isEmpty = (stage: string) => !rows.some((r) => r.status === stage);
  const hiddenCount = PIPELINE_STAGES.filter((s) => isEmpty(s) && !CORE_STAGES.has(s)).length;
  const stages = PIPELINE_STAGES.filter((s) => showEmpty || !isEmpty(s) || CORE_STAGES.has(s));

  return (
    <div>
    <div className="flex items-start gap-3 overflow-x-auto pb-2" aria-label="Pipeline stages">
      {stages.map((stage) => {
        const stageRows = rows.filter((r) => r.status === stage);
        const count = counts?.[stage] ?? stageRows.length;
        return (
          <section
            key={stage}
            aria-label={`${statusLabel(stage)}, ${count}`}
            className="flex max-h-[calc(100dvh-260px)] min-h-60 w-[248px] shrink-0 flex-col rounded-lg bg-sunken p-2"
          >
            <h3 className="flex items-center gap-2 px-1.5 pb-2.5 pt-1.5 text-[13px] font-[620] text-foreground">
              <i aria-hidden className={cn("size-1.5 rounded-full", DOT[STATUS_TONE[stage] ?? "neutral"])} />
              {statusLabel(stage)}
              <span className="font-medium tabular-nums text-muted-foreground">{count}</span>
            </h3>
            <ul className="relative -mr-1 flex min-h-0 flex-col gap-2 overflow-y-auto overscroll-contain pr-1">
              {stageRows.map((row) => {
                const active = row.id === selectedId;
                return (
                  <li
                    key={row.id}
                    className={cn(
                      "rounded border bg-card p-3 transition-colors",
                      // One shadow value per state: the base shadow and the active
                      // card's inset accent bar must not compete for --tw-shadow.
                      active
                        ? "border-primary-line shadow-[inset_3px_0_0_var(--primary),var(--shadow)]"
                        : "border-border shadow-subtle"
                    )}
                  >
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => onSelect(row)}
                      className="block w-full rounded-[4px] text-left"
                    >
                      <span className="flex items-start gap-2.5">
                        <CompanyLogo name={row.jobCompany} size="sm" />
                        <span className="min-w-0">
                          <span className="block text-[13.5px] font-[580] leading-[1.35] text-foreground">
                            {row.jobTitle}
                          </span>
                          <span className="block truncate text-[12.5px] text-muted-foreground">{row.jobCompany}</span>
                        </span>
                      </span>
                      {minFitScore !== undefined ? (
                        <span className="mt-2 flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
                          <ListChecks className="size-3.5 flex-none" aria-hidden />
                          <span className="line-clamp-2">{nextActionFor(row, minFitScore)}</span>
                        </span>
                      ) : null}
                      <span className="mt-2.5 flex items-center justify-between gap-2">
                        <FitMeter score={row.fitScore} />
                        <span className="text-[12px] text-muted-foreground">
                          {new Date(row.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                        </span>
                      </span>
                    </button>
                    {onStatusChange ? (
                      <>
                        <label htmlFor={`board-stage-${row.id}`} className="sr-only">
                          Move {row.jobTitle} to stage
                        </label>
                        <select
                          id={`board-stage-${row.id}`}
                          value={row.status}
                          disabled={busyId === row.id}
                          onChange={(e) => onStatusChange(row, e.target.value)}
                          className="sel mt-2.5 h-[30px] w-full text-[12.5px] shadow-none"
                        >
                          {APPLICATION_STATUSES.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </>
                    ) : null}
                  </li>
                );
              })}
              {stageRows.length === 0 ? (
                <li className="px-2 py-[18px] text-center text-[12.5px] text-muted-foreground">
                  No applications in this stage.
                </li>
              ) : null}
            </ul>
          </section>
        );
      })}
    </div>
    {hiddenCount > 0 ? (
      <button
        type="button"
        onClick={() => setShowEmpty((v) => !v)}
        aria-pressed={showEmpty}
        className="mt-2 inline-flex items-center gap-1.5 rounded-sm px-2 py-1 text-[13px] text-muted-foreground transition-colors hover:bg-sunken hover:text-foreground"
      >
        {showEmpty ? <EyeOff className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}
        {showEmpty ? "Hide empty stages" : `Show ${hiddenCount} empty ${hiddenCount === 1 ? "stage" : "stages"}`}
      </button>
    ) : null}
    </div>
  );
}
