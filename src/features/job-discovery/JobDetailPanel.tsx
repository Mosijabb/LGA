"use client";

// ---------------------------------------------------------------------------
// Discovered-job side panel
// ---------------------------------------------------------------------------
// Shows one discovered job beside the list so the user can assess and prepare
// without leaving the table. Actions are passed in by the parent, so this
// component holds no business logic and makes no requests itself.
import Link from "next/link";
import { ExternalLink, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { DiscoverJobView } from "@/app/discover/discover-client";

export interface JobDetailPanelProps {
  job: DiscoverJobView;
  busy: boolean;
  canPrepare: boolean;
  minFitScore: number;
  onClose: () => void;
  onAssess: () => void;
  onPrepare: () => void;
}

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

  return (
    <aside aria-label="Job details" className="flex h-full flex-col gap-4 border-l border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <h2 className="text-base font-semibold leading-snug text-foreground">{job.title}</h2>
          <p className="text-sm text-muted-foreground">
            {job.company}
            {job.location ? ` · ${job.location}` : ""}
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
            {assessed ? job.score : "Not assessed"}
            {assessed ? (
              <span className="ml-1 text-xs font-normal text-muted-foreground">
                {aboveThreshold ? "· above threshold" : `· below ${minFitScore}`}
              </span>
            ) : null}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Source</dt>
          <dd className="text-foreground">{job.sourceName ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Found</dt>
          <dd className="tabular-nums text-foreground">{new Date(job.firstSeenAt).toLocaleDateString()}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Application</dt>
          <dd>
            {job.applicationId ? (
              <Badge variant={job.applicationStatus === "READY_TO_APPLY" ? "success" : "primary"}>
                {(job.applicationStatus ?? "").replace(/_/g, " ").toLowerCase()}
              </Badge>
            ) : (
              <span className="text-foreground">None</span>
            )}
          </dd>
        </div>
      </dl>

      <div className="rounded-md border border-border bg-surface-secondary px-3 py-2">
        <p className="text-xs font-medium text-muted-foreground">Next step</p>
        <p className="text-sm text-foreground">
          {!assessed
            ? "Assess this job against your Master CV to see its fit."
            : job.applicationId
              ? "Tracked in Applications."
              : aboveThreshold
                ? "Meets your threshold. Prepare a tailored CV and cover letter."
                : "Below your threshold. Re-assess after updating your Master CV, or skip it."}
        </p>
      </div>

      <div className="mt-auto flex flex-col gap-2">
        <Button variant="outline" onClick={onAssess} disabled={busy} loading={busy}>
          {assessed ? "Re-assess fit" : "Assess fit"}
        </Button>
        {canPrepare ? (
          <Button onClick={onPrepare} disabled={busy}>
            Prepare application
          </Button>
        ) : null}
        {job.applicationId ? (
          <Button asChild variant="outline">
            <Link href={`/applications/${job.applicationId}`}>Open application</Link>
          </Button>
        ) : null}
        <Button asChild variant="ghost" className={cn("justify-start text-muted-foreground")}>
          <a href={job.sourceUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-4" aria-hidden /> Original posting
          </a>
        </Button>
      </div>
    </aside>
  );
}
