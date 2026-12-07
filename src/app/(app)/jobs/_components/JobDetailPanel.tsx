"use client";

// ---------------------------------------------------------------------------
// Job detail panel (reference `.detail`)
// ---------------------------------------------------------------------------
// Loads one job from GET /api/jobs/[id] (read-only) and shows the stored match
// analysis: score ring, per-dimension breakdown, reasons, matched skills, gaps
// and concerns. Actions are links only; nothing is written from here.
import Link from "next/link";
import { useEffect, useState } from "react";
import { Briefcase, CalendarDays, ExternalLink, Banknote, MapPin, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fitTone } from "@/components/ui/fit-meter";
import { CompanyLogo } from "@/features/applications/company-logo";
import { statusLabel } from "@/app/(app)/applications/status";
import { INTERVIEW_CHANCE_KEY } from "@/lib/matching/types";

import type { JobListingItem } from "../jobs-client";

interface JobDetail extends JobListingItem {
  salaryRaw: string | null;
  matchBreakdown: unknown;
  matchMatched: unknown;
  matchMissing: unknown;
  matchConcerns: unknown;
  matchReasons: unknown;
}

const RING = { success: "var(--success)", primary: "var(--primary)", warning: "var(--warning)" } as const;
const VERDICT = { success: "Strong fit", primary: "Good fit", warning: "Partial fit" } as const;

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.trim() !== "") : [];
}

function numbers(value: unknown): Array<[string, number]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.entries(value as Record<string, unknown>).filter(
    (e): e is [string, number] => typeof e[1] === "number" && Number.isFinite(e[1])
  );
}

function humanize(key: string): string {
  const s = key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function salary(job: Pick<JobDetail, "salaryRaw" | "salaryMin" | "salaryMax" | "currency">): string | null {
  if (job.salaryMin || job.salaryMax) {
    const fmt = (v: string | null) => (v ? Number(v).toLocaleString() : "?");
    return `${fmt(job.salaryMin)}–${fmt(job.salaryMax)}${job.currency ? ` ${job.currency}` : ""}`;
  }
  return job.salaryRaw ?? null;
}

export function JobDetailPanel({
  jobId,
  initial,
  minFitScore,
  onClose,
}: {
  jobId: string;
  /** Row data already on screen, shown while the full record loads. */
  initial: JobListingItem | null;
  minFitScore: number;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<JobDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/jobs/${encodeURIComponent(jobId)}`)
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.data?.job) throw new Error(body?.error?.message ?? "Could not load this job.");
        if (!cancelled) setDetail(body.data.job as JobDetail);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load this job.");
      });
    return () => {
      cancelled = true;
    };
  }, [jobId]);

  const job: (JobListingItem & Partial<JobDetail>) | null = detail ?? initial;

  if (!job) {
    return (
      <div className="p-[18px]" aria-busy={!error}>
        <div className="mb-4 flex justify-end">
          <CloseButton onClose={onClose} />
        </div>
        {error ? (
          <p className="text-center text-muted-foreground">{error}</p>
        ) : (
          <div className="space-y-3">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-24 w-full" />
          </div>
        )}
      </div>
    );
  }

  const tone = job.score !== null ? fitTone(job.score) : null;
  const allScores = numbers(detail?.matchBreakdown);
  // The interview chance rides in the breakdown JSON but is not a fit criterion.
  const breakdown = allScores.filter(([key]) => key !== INTERVIEW_CHANCE_KEY);
  const interviewChance = allScores.find(([key]) => key === INTERVIEW_CHANCE_KEY)?.[1] ?? null;
  const reasons = strings(detail?.matchReasons);
  const matched = strings(detail?.matchMatched);
  const missing = strings(detail?.matchMissing);
  const concerns = strings(detail?.matchConcerns);
  const pay = salary({
    salaryRaw: detail?.salaryRaw ?? null,
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    currency: job.currency,
  });
  const found = new Date(job.firstSeenAt);

  return (
    <div role="region" aria-label={`Details for ${job.title}`}>
      {/* Head */}
      <div className="border-b border-line-soft px-[18px] pb-3.5 pt-[18px]">
        <div className="flex items-start gap-3">
          <CompanyLogo name={job.company} />
          <div className="min-w-0 flex-1">
            <h2 className="text-[16px] font-[640] leading-[1.3] tracking-[-0.01em] text-foreground">{job.title}</h2>
            <p className="text-[13px] text-muted-foreground">{job.company}</p>
          </div>
          <CloseButton onClose={onClose} />
        </div>
        <div className="mt-3.5 grid grid-cols-2 gap-x-3.5 gap-y-2.5 text-[13px] text-text-2">
          <Meta icon={<MapPin className="size-4" />}>
            {job.location || "Location not listed"}
            {job.isRemote ? " (remote)" : ""}
          </Meta>
          <Meta icon={<Briefcase className="size-4" />}>{job.employmentType ? humanize(job.employmentType) : "Type not listed"}</Meta>
          <Meta icon={<CalendarDays className="size-4" />}>
            Found {found.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
          </Meta>
          <Meta icon={<Banknote className="size-4" />}>{pay ?? "Salary not listed"}</Meta>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2 border-b border-line-soft bg-muted/50 px-[18px] py-3">
        <Button asChild>
          <a href={job.sourceUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-4" aria-hidden /> Open posting
          </a>
        </Button>
        {job.applicationId ? (
          <Button asChild variant="default">
            <Link href={`/applications/${job.applicationId}`}>
              Open application
              {job.applicationStatus ? (
                <span className="text-muted-foreground">({statusLabel(job.applicationStatus)})</span>
              ) : null}
            </Link>
          </Button>
        ) : null}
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
              {job.score === null
                ? "This job has not been scored against your profile yet."
                : breakdown.length > 0
                  ? `Scored on ${breakdown.length} criteria. Your threshold is ${minFitScore}.`
                  : `Your threshold is ${minFitScore}.`}
            </p>
            {interviewChance !== null ? (
              <p
                className="mt-0.5 text-[13px] text-muted-foreground"
                title="A rough estimate from fit, location, how fresh the ad is and the type of hiring. Not a prediction."
              >
                Interview chance (estimate):{" "}
                <span className="font-semibold tabular-nums text-foreground">~{interviewChance}%</span>
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {!detail && !error ? (
        <div className="space-y-2 px-[18px] py-4" aria-busy>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ) : null}
      {error ? <p className="px-[18px] py-4 text-[13px] text-destructive">{error}</p> : null}

      {breakdown.length > 0 ? (
        <Section title="Fit breakdown">
          {breakdown.map(([key, value]) => (
            <div key={key} className="grid grid-cols-[96px_1fr_28px] items-center gap-2.5 py-[5px] text-[13px]">
              <span className="truncate text-text-2">{humanize(key)}</span>
              <span className="h-2 overflow-hidden rounded-[4px] bg-sunken" aria-hidden>
                <span
                  className={value < 70 ? "block h-full rounded-[4px] bg-warning" : "block h-full rounded-[4px] bg-primary"}
                  style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
                />
              </span>
              <b className="text-right font-semibold tabular-nums">{value}</b>
            </div>
          ))}
        </Section>
      ) : null}

      {reasons.length > 0 ? (
        <Section title="Why it fits">
          <ul className="list-disc space-y-1 pl-4 text-[13.5px] text-text-2">
            {reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </Section>
      ) : null}

      {matched.length > 0 || missing.length > 0 ? (
        <Section title="Matched">
          {matched.length > 0 ? (
            <Tags items={matched} tone="ok" />
          ) : (
            <p className="text-[13px] text-muted-foreground">No matched skills recorded.</p>
          )}
          {missing.length > 0 ? (
            <>
              <h4 className="mb-2.5 mt-3.5 text-[12.5px] font-semibold text-muted-foreground">Gaps to address</h4>
              <Tags items={missing} tone="gap" />
            </>
          ) : null}
        </Section>
      ) : null}

      {concerns.length > 0 ? (
        <Section title="Concerns">
          <ul className="list-disc space-y-1 pl-4 text-[13.5px] text-text-2">
            {concerns.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </Section>
      ) : null}

      <p className="px-[18px] py-4 text-[12.5px] text-muted-foreground">
        Source: {job.sources.length > 0 ? job.sources.map((s) => s.name).join(", ") : (job.source?.name ?? "unknown")}.
        {" "}Status: <Badge variant="neutral">{humanize(job.status)}</Badge>
      </p>
    </div>
  );
}

function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      aria-label="Close details"
      onClick={onClose}
      className="-mr-1.5 -mt-1 grid size-8 flex-none place-items-center rounded-sm text-muted-foreground transition-colors hover:bg-sunken"
    >
      <X className="size-4" aria-hidden />
    </button>
  );
}

function Meta({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-[7px]">
      <span className="flex-none text-muted-foreground" aria-hidden>
        {icon}
      </span>
      <span className="truncate">{children}</span>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-line-soft px-[18px] py-4">
      <h3 className="mb-2.5 text-[12.5px] font-semibold text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

function Tags({ items, tone }: { items: string[]; tone: "ok" | "gap" }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((t) => (
        <span
          key={t}
          className={
            tone === "ok"
              ? "inline-flex h-6 items-center rounded-sm border border-success/30 bg-success-soft px-[9px] text-[12.5px] text-success"
              : "inline-flex h-6 items-center rounded-sm border border-warning/30 bg-warning-soft px-[9px] text-[12.5px] text-warning"
          }
        >
          {t}
        </span>
      ))}
    </div>
  );
}
