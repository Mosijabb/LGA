"use client";

// ---------------------------------------------------------------------------
// Application side panel
// ---------------------------------------------------------------------------
// Shows one application's essentials next to the list, so the user can triage
// without leaving the table. Full documents and history stay on the detail page.
import Link from "next/link";
import { ExternalLink, Maximize2, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { STATUS_TONE, nextActionFor, statusLabel, type PipelineRow } from "./pipeline";

export interface ApplicationSidePanelProps {
  row: PipelineRow;
  minFitScore: number;
  onClose: () => void;
  onStatusChange: (row: PipelineRow, status: string) => void;
  busy: boolean;
  statusOptions: ReadonlyArray<{ id: string; label: string }>;
}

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

  return (
    <aside
      aria-label="Application details"
      className="flex h-full flex-col gap-4 border-l border-border bg-surface p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <h2 className="truncate text-base font-semibold text-foreground">{row.jobTitle}</h2>
          <p className="truncate text-sm text-muted-foreground">
            {row.jobCompany}
            {row.jobLocation ? ` · ${row.jobLocation}` : ""}
          </p>
        </div>
        <Button variant="ghost" size="icon" aria-label="Close details" onClick={onClose} className="shrink-0">
          <X className="size-4" aria-hidden />
        </Button>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Fit score</dt>
          <dd className="font-semibold tabular-nums text-foreground">
            {row.fitScore ?? "Not assessed"}
            {row.fitScore !== null ? (
              <span className="ml-1 text-xs font-normal text-muted-foreground">
                {row.fitScore >= minFitScore ? "· above threshold" : `· below ${minFitScore}`}
              </span>
            ) : null}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Stage</dt>
          <dd>
            <Badge variant={STATUS_TONE[row.status] ?? "neutral"}>{statusLabel(row.status)}</Badge>
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Documents</dt>
          <dd className="text-foreground">
            {hasCv && hasLetter ? "CV and cover letter" : hasCv || hasLetter ? "Partial" : "None yet"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Last updated</dt>
          <dd className="text-foreground">{new Date(row.updatedAt).toLocaleDateString()}</dd>
        </div>
      </dl>

      <div className="rounded-md border border-border bg-surface-secondary px-3 py-2">
        <p className="text-xs font-medium text-muted-foreground">Next action</p>
        <p className="text-sm text-foreground">{nextActionFor(row, minFitScore)}</p>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="panel-status" className="text-xs font-medium text-muted-foreground">
          Move to stage
        </label>
        <select
          id="panel-status"
          value={row.status}
          disabled={busy}
          onChange={(event) => onStatusChange(row, event.target.value)}
          className={cn(
            "h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
            "disabled:cursor-not-allowed disabled:opacity-50"
          )}
        >
          {statusOptions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-auto flex flex-col gap-2">
        <Button asChild>
          <Link href={`/applications/${row.id}`}>
            <Maximize2 className="size-4" aria-hidden /> Open full details
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={`/applications/${row.id}#documents`}>
            <ExternalLink className="size-4" aria-hidden /> Documents and history
          </Link>
        </Button>
      </div>
    </aside>
  );
}
