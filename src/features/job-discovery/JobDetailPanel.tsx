"use client";

// ---------------------------------------------------------------------------
// Discovered-job side panel
// ---------------------------------------------------------------------------
// Shows one discovered job beside the list so the user can assess and prepare
// without leaving the table. Actions are passed in by the parent, so this
// component holds no business logic and makes no requests itself.
// Layout follows the reference detail panel (head, meta, actions, verdict).
import Link from "next/link";
import { CalendarDays, Database, ExternalLink, FileText, MapPin, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fitTone } from "@/components/ui/fit-meter";
import { CompanyLogo } from "@/features/applications/company-logo";
import { statusLabel } from "@/app/(app)/applications/status";

import type { DiscoverJobView } from "@/app/(app)/discover/discover-client";
import { formatDate } from "@/lib/utils";

export interface JobDetailPanelProps {
  job: DiscoverJobView;
  busy: boolean;
  canPrepare: boolean;
  minFitScore: number;
  onClose: () => void;
  onAssess: () => void;
  onPrepare: () => void;
}

const RING = { success: "var(--success)", primary: "var(--primary)", warning: "var(--warning)" } as const;
const VERDICT = { success: "Strong fit", primary: "Good fit", warning: "Partial fit" } as const;

export function JobDetailPanel({
  job,
  busy,
  canPrepare,
  minFitScore,
  onClose,
  onAssess,
  onPrepare,
}: JobDetailPanelProps) {
  const assessed = job.score !== null;
  const aboveThreshold = assessed && job.score !== null && job.score >= minFitScore;
  const tone = job.score !== null ? fitTone(job.score) : null;

  return (
    <div role="region" aria-label="Job details">
      {/* Head */}
      <div className="border-b border-line-soft px-[18px] pb-3.5 pt-[18px]">
        <div className="flex items-start gap-3">
          <CompanyLogo name={job.company} />
          <div className="min-w-0 flex-1">
            <h2 className="text-[16px] font-[640] leading-[1.3] tracking-[-0.01em] text-foreground">{job.title}</h2>
            <p className="text-[13px] text-muted-foreground">{job.company}</p>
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
            <span className="truncate">{job.location ?? "Location not listed"}</span>
          </div>
          <div className="flex min-w-0 items-center gap-[7px]">
            <Database className="size-4 flex-none text-muted-foreground" aria-hidden />
            <span className="truncate">{job.sourceName ?? "Unknown source"}</span>
          </div>
          <div className="flex min-w-0 items-center gap-[7px]">
            <CalendarDays className="size-4 flex-none text-muted-foreground" aria-hidden />
            <span className="truncate tabular-nums">Found {formatDate(job.firstSeenAt)}</span>
          </div>
          <div className="flex min-w-0 items-center gap-[7px]">
            <FileText className="size-4 flex-none text-muted-foreground" aria-hidden />
            {job.applicationId ? (
              <Badge variant={job.applicationStatus === "READY_TO_APPLY" ? "success" : "primary"}>
                {statusLabel(job.applicationStatus ?? "")}
              </Badge>
            ) : (
              <span>No application</span>
            )}
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2 border-b border-line-soft bg-muted/50 px-[18px] py-3">
        {canPrepare ? (
          <Button onClick={onPrepare} disabled={busy}>
            Prepare application
          </Button>
        ) : null}
        <Button variant={canPrepare ? "default" : "primary"} onClick={onAssess} disabled={busy} loading={busy}>
          {assessed ? "Re-assess fit" : "Assess fit"}
        </Button>
        {job.applicationId ? (
          <Button asChild variant="default">
            <Link href={`/applications/${job.applicationId}`}>Open application</Link>
          </Button>
        ) : null}
        <Button asChild variant="ghost">
          <a href={job.sourceUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-4" aria-hidden /> Original posting
          </a>
        </Button>
      </div>

      {/* Verdict */}
      <section className="border-b border-line-soft px-[18px] py-4">
        <div className="flex items-center gap-3.5">
          <div
            aria-hidden
            className="grid size-16 flex-none place-items-center rounded-full"
            style={{
              background:
                tone && job.score !== null
                  ? `conic-gradient(${RING[tone]} ${Math.min(100, Math.max(0, job.score))}%, var(--border) 0)`
                  : "var(--border)",
            }}
          >
            <span className="grid size-[50px] place-items-center rounded-full bg-card text-[18px] font-[680] tracking-[-0.02em] text-foreground">
              {job.score ?? "–"}
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-[14.5px] font-semibold text-foreground">
              {tone ? VERDICT[tone] : "Not assessed"}
              <span className="sr-only">, fit score {job.score ?? "not available"}</span>
            </p>
            <p className="text-[13px] text-muted-foreground">
              {assessed ? (aboveThreshold ? `Above your threshold of ${minFitScore}.` : `Below your threshold of ${minFitScore}.`) : "Not scored yet."}
            </p>
          </div>
        </div>
      </section>

      {/* Next step */}
      <section className="px-[18px] py-4">
        <h3 className="mb-2.5 text-[12.5px] font-semibold text-muted-foreground">Next step</h3>
        <p className="text-[13.5px] text-text-2">
          {!assessed
            ? "Assess this job against your Master CV to see its fit."
            : job.applicationId
              ? "Tracked in Applications."
              : aboveThreshold
                ? "Meets your threshold. Prepare a tailored CV and cover letter."
                : "Below your threshold. Re-assess after updating your Master CV, or skip it."}
        </p>
      </section>
    </div>
  );
}
