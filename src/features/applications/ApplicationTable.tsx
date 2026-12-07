"use client";

// Reference-styled applications table (table card, company logo, fit meter,
// documents badge, inline stage pill). Shared by /applications and /pipeline.
import { ChevronDown } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { FitMeter } from "@/components/ui/fit-meter";
import { cn } from "@/lib/utils";
import { APPLICATION_STATUSES, statusLabel } from "@/app/(app)/applications/status";

import { CompanyLogo } from "./company-logo";
import { STATUS_TONE, nextActionFor, type BadgeTone, type PipelineRow } from "./pipeline";

/** Pill colours per tone (reference `.pill`), used by the inline stage control. */
export const PILL_TONE: Record<BadgeTone, string> = {
  neutral: "bg-sunken text-text-2",
  primary: "bg-primary-soft text-primary",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-destructive-soft text-destructive",
};

const PILL_TEXT: Record<BadgeTone, string> = {
  neutral: "text-text-2",
  primary: "text-primary",
  success: "text-success",
  warning: "text-warning",
  danger: "text-destructive",
};

/** Stage as a coloured pill that is also a native select. */
export function StagePillSelect<T extends PipelineRow>({
  row,
  busy,
  onChange,
  className,
}: {
  row: T;
  busy: boolean;
  onChange: (row: T, status: string) => void;
  className?: string;
}) {
  const tone = STATUS_TONE[row.status] ?? "neutral";
  return (
    <span className={cn("relative inline-flex", className)}>
      <label className="sr-only" htmlFor={`stage-${row.id}`}>
        Stage for {row.jobTitle}
      </label>
      <select
        id={`stage-${row.id}`}
        value={row.status}
        disabled={busy}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
        onChange={(e) => onChange(row, e.target.value)}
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
        className={cn("pointer-events-none absolute right-1.5 top-1/2 size-3 -translate-y-1/2", PILL_TEXT[tone])}
      />
    </span>
  );
}

export function ApplicationTable<T extends PipelineRow>({
  rows,
  selectedId,
  busyId,
  minFitScore,
  onSelect,
  onStatusChange,
}: {
  rows: T[];
  selectedId: string | null;
  busyId: string | null;
  minFitScore: number;
  onSelect: (row: T) => void;
  onStatusChange: (row: T, status: string) => void;
}) {
  const th = "h-9 whitespace-nowrap border-b border-border bg-muted/40 px-3.5 text-left text-[12.5px] font-[550] text-muted-foreground";
  const td = "h-[58px] border-b border-line-soft px-3.5 align-middle";
  return (
    <Card className="overflow-hidden">
      <div className="relative overflow-x-auto">
        <table className="w-full border-collapse sm:min-w-[40rem]">
          <caption className="sr-only">Applications, {rows.length} shown</caption>
          <thead>
            <tr>
              <th scope="col" className={th}>Role</th>
              <th scope="col" className={th}>Fit</th>
              <th scope="col" className={cn(th, "hidden 2xl:table-cell")}>Location</th>
              <th scope="col" className={cn(th, "hidden md:table-cell")}>Documents</th>
              <th scope="col" className={cn(th, "hidden sm:table-cell")}>Stage</th>
              <th scope="col" className={cn(th, "hidden 2xl:table-cell")}>Next action</th>
              <th scope="col" className={cn(th, "hidden text-right sm:table-cell")}>Updated</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const active = row.id === selectedId;
              const complete = row.documentKinds.includes("TAILORED_CV") && row.documentKinds.includes("COVER_LETTER");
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
                      <CompanyLogo name={row.jobCompany} className="hidden sm:grid" />
                      <div className="min-w-0">
                        <div className="max-w-[58vw] truncate font-[580] text-foreground sm:max-w-[36rem]" title={row.jobTitle}>{row.jobTitle}</div>
                        <div className="truncate text-[12.5px] text-muted-foreground">
                          {row.jobCompany}
                          <span className="sm:hidden"> · {statusLabel(row.status)}</span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className={td}>
                    <FitMeter score={row.fitScore} className="min-w-[70px]" />
                  </td>
                  <td className={cn(td, "hidden whitespace-nowrap text-[13px] text-text-2 2xl:table-cell")}>
                    {row.jobLocation ?? <span className="text-muted-foreground">Not listed</span>}
                  </td>
                  <td className={cn(td, "hidden md:table-cell")}>
                    {complete ? (
                      <Badge variant="success">CV + letter</Badge>
                    ) : row.documentKinds.length > 0 ? (
                      <Badge variant="warning">Partial</Badge>
                    ) : (
                      <span className="text-[12.5px] text-muted-foreground">None</span>
                    )}
                  </td>
                  <td className={cn(td, "hidden sm:table-cell")}>
                    <StagePillSelect row={row} busy={busyId === row.id} onChange={onStatusChange} />
                  </td>
                  <td className={cn(td, "hidden max-w-[16rem] text-[12.5px] text-muted-foreground 2xl:table-cell")}>
                    <span className="line-clamp-1">{nextActionFor(row, minFitScore)}</span>
                  </td>
                  <td className={cn(td, "hidden whitespace-nowrap text-right text-[13px] tabular-nums text-muted-foreground sm:table-cell")}>
                    {new Date(row.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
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

