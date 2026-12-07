"use client";

// ---------------------------------------------------------------------------
// Application side panel
// ---------------------------------------------------------------------------
// Shows one application's essentials next to the list, so the user can triage
// without leaving the table. Full documents and history stay on the detail page.
// Layout follows the reference detail panel: head, meta grid, action bar, then
// sections (fit verdict, next action).
import Link from "next/link";
import { CalendarDays, ExternalLink, FileText, MapPin, Maximize2, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fitTone } from "@/components/ui/fit-meter";

import { CompanyLogo } from "./company-logo";
import { STATUS_TONE, nextActionFor, statusLabel, type PipelineRow } from "./pipeline";
import { formatDate } from "@/lib/utils";

export interface ApplicationSidePanelProps {
  row: PipelineRow;
  minFitScore: number;
  onClose: () => void;
  onStatusChange: (row: PipelineRow, status: string) => void;
  busy: boolean;
  statusOptions: ReadonlyArray<{ id: string; label: string }>;
}

const RING_COLOR = {
  success: "var(--success)",
  primary: "var(--primary)",
  warning: "var(--warning)",
} as const;

const VERDICT = {
  success: "Strong fit",
  primary: "Good fit",
  warning: "Partial fit",
} as const;

export function ApplicationSidePanel({
  row,
  minFitScore,
  onClose,
  onStatusChange,
  busy,
  statusOptions,
}: ApplicationSidePanelProps) {
  const hasCv = row.documentKinds.includes("TAILORED_CV");
  const hasLetter = row.documentKinds.includes("COVER_LETTER");
  const documents = hasCv && hasLetter ? "CV and cover letter" : hasCv || hasLetter ? "Partial documents" : "No documents yet";
  const tone = row.fitScore !== null ? fitTone(row.fitScore) : null;

  return (
    <div aria-label="Application details" role="region">
      {/* Head */}
      <div className="border-b border-line-soft px-[18px] pb-3.5 pt-[18px]">
        <div className="flex items-start gap-3">
          <CompanyLogo name={row.jobCompany} />
          <div className="min-w-0 flex-1">
            <h2 className="text-[16px] font-[640] leading-[1.3] tracking-[-0.01em] text-foreground">{row.jobTitle}</h2>
            <p className="text-[13px] text-muted-foreground">{row.jobCompany}</p>
          </div>
          <button
            type="button"
            aria-label="Close details"
            onClick={onClose}
            className="-mr-1.5 -mt-1 grid size-8 flex-none place-items-center rounded-sm text-muted-foreground transition-colors hover:bg-sunken"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <div className="mt-3.5 grid grid-cols-2 gap-x-3.5 gap-y-2.5 text-[13px] text-text-2">
          <div className="flex min-w-0 items-center gap-[7px]">
            <MapPin className="size-4 flex-none text-muted-foreground" aria-hidden />
            <span className="truncate">{row.jobLocation ?? "Location not listed"}</span>
          </div>
          <div className="flex items-center gap-[7px]">
            <Badge variant={STATUS_TONE[row.status] ?? "neutral"}>
              <i aria-hidden className="size-1.5 rounded-full bg-current" />
              {statusLabel(row.status)}
            </Badge>
          </div>
          <div className="flex min-w-0 items-center gap-[7px]">
            <FileText className="size-4 flex-none text-muted-foreground" aria-hidden />
            <span className="truncate">{documents}</span>
          </div>
          <div className="flex min-w-0 items-center gap-[7px]">
            <CalendarDays className="size-4 flex-none text-muted-foreground" aria-hidden />
            <span className="truncate">Updated {formatDate(row.updatedAt)}</span>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2 border-b border-line-soft bg-muted/50 px-[18px] py-3">
        <Button asChild>
          <Link href={`/applications/${row.id}`}>
            <Maximize2 className="size-4" aria-hidden /> Open full details
          </Link>
        </Button>
        <Button asChild variant="default">
          <Link href={`/applications/${row.id}#documents`}>
            <ExternalLink className="size-4" aria-hidden /> Documents and history
          </Link>
        </Button>
      </div>

      {/* Fit verdict */}
      <section className="border-b border-line-soft px-[18px] py-4">
        <div className="flex items-center gap-3.5">
          <div
            className="grid size-16 flex-none place-items-center rounded-full"
            style={{
              background:
                tone && row.fitScore !== null
                  ? `conic-gradient(${RING_COLOR[tone]} ${Math.min(100, Math.max(0, row.fitScore))}%, var(--border) 0)`
                  : "var(--border)",
            }}
            aria-hidden
          >
            <span className="grid size-[50px] place-items-center rounded-full bg-card text-[18px] font-[680] tracking-[-0.02em] text-foreground">
              {row.fitScore ?? "–"}
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-[14.5px] font-semibold text-foreground">
              {tone ? VERDICT[tone] : "Not assessed"}
              <span className="sr-only">, fit score {row.fitScore ?? "not available"}</span>
            </p>
            <p className="text-[13px] text-muted-foreground">
              {row.fitScore === null
                ? "Assess this role against your Master CV to get a score."
                : row.fitScore >= minFitScore
                  ? `Above your threshold of ${minFitScore}.`
                  : `Below your threshold of ${minFitScore}.`}
            </p>
          </div>
        </div>
      </section>

      {/* Next action */}
      <section className="border-b border-line-soft px-[18px] py-4">
        <h3 className="mb-2.5 text-[12.5px] font-semibold text-muted-foreground">Next action</h3>
        <p className="text-[13.5px] text-text-2">{nextActionFor(row, minFitScore)}</p>
      </section>

      {/* Stage */}
      <section className="px-[18px] py-4">
        <label htmlFor="panel-status" className="mb-2.5 block text-[12.5px] font-semibold text-muted-foreground">
          Move to stage
        </label>
        <select
          id="panel-status"
          value={row.status}
          disabled={busy}
          onChange={(event) => onStatusChange(row, event.target.value)}
          className="sel w-full"
        >
          {statusOptions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </section>
    </div>
  );
}
