// ---------------------------------------------------------------------------
// Activity report (pure logic + one query)
// ---------------------------------------------------------------------------
// Builds a flat, chronological activity log from persisted records so the CSV
// can be used for external reporting (e.g. Arbetsförmedlingen). Every row comes
// from a real database record with a timestamp; nothing is inferred.
import type { PrismaClient } from "@prisma/client";

export type ActivityKind =
  | "DISCOVERED"
  | "ASSESSED"
  | "SHORTLISTED"
  | "PREPARED"
  | "APPLIED"
  | "INTERVIEW"
  | "OFFER"
  | "REJECTED"
  | "WITHDRAWN";

export interface ActivityRow {
  date: string;
  kind: ActivityKind;
  jobTitle: string;
  company: string;
  location: string;
  status: string;
  source: string;
  fitScore: string;
  note: string;
}

export interface ActivityReport {
  from: string;
  to: string;
  generatedAt: string;
  totals: Record<ActivityKind, number> & { total: number };
  rows: ActivityRow[];
}

export interface BuildActivityReportInput {
  workspaceId: string;
  from: Date;
  to: Date;
  prisma: PrismaClient;
}

/** Stage changes that count as reportable activity. */
const STAGE_KINDS: Record<string, ActivityKind> = {
  ASSESSED: "ASSESSED",
  AWAITING_ASSESSMENT: "DISCOVERED",
  SHORTLISTED: "SHORTLISTED",
  PREPARING_APPLICATION: "PREPARED",
  READY_TO_APPLY: "PREPARED",
  APPLIED: "APPLIED",
  INTERVIEW: "INTERVIEW",
  OFFER: "OFFER",
  REJECTED: "REJECTED",
  WITHDRAWN: "WITHDRAWN",
};

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Collect every job-search activity in the window. Uses three queries (jobs
 * discovered, application events, applications submitted) and merges them into
 * one chronological list.
 */
export async function buildActivityReport(input: BuildActivityReportInput): Promise<ActivityReport> {
  const { workspaceId, from, to, prisma } = input;

  const [jobs, events, applications] = await Promise.all([
    prisma.jobListing.findMany({
      where: { workspaceId, firstSeenAt: { gte: from, lte: to } },
      select: {
        id: true,
        title: true,
        company: true,
        location: true,
        status: true,
        firstSeenAt: true,
        source: { select: { name: true } },
        matches: { select: { score: true }, take: 1, orderBy: { computedAt: "desc" } },
      },
      orderBy: { firstSeenAt: "desc" },
      take: 5000,
    }),
    prisma.applicationEvent.findMany({
      where: { workspaceId, createdAt: { gte: from, lte: to } },
      select: {
        id: true,
        toStatus: true,
        note: true,
        createdAt: true,
        application: {
          select: {
            job: {
              select: {
                title: true,
                company: true,
                location: true,
                source: { select: { name: true } },
                matches: { select: { score: true }, take: 1, orderBy: { computedAt: "desc" } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 5000,
    }),
    prisma.application.findMany({
      where: { workspaceId, appliedAt: { gte: from, lte: to } },
      select: {
        id: true,
        appliedAt: true,
        status: true,
        job: {
          select: {
            title: true,
            company: true,
            location: true,
            source: { select: { name: true } },
            matches: { select: { score: true }, take: 1, orderBy: { computedAt: "desc" } },
          },
        },
      },
      orderBy: { appliedAt: "desc" },
      take: 5000,
    }),
  ]);

  const rows: ActivityRow[] = [];

  for (const job of jobs) {
    rows.push({
      date: isoDay(job.firstSeenAt),
      kind: "DISCOVERED",
      jobTitle: job.title,
      company: job.company,
      location: job.location ?? "",
      status: job.status,
      source: job.source?.name ?? "",
      fitScore: job.matches[0]?.score != null ? String(job.matches[0].score) : "",
      note: "",
    });
  }

  for (const event of events) {
    const kind = STAGE_KINDS[event.toStatus] ?? null;
    if (!kind) continue;
    const job = event.application.job;
    rows.push({
      date: isoDay(event.createdAt),
      kind,
      jobTitle: job.title,
      company: job.company,
      location: job.location ?? "",
      status: event.toStatus,
      source: job.source?.name ?? "",
      fitScore: job.matches[0]?.score != null ? String(job.matches[0].score) : "",
      note: event.note ?? "",
    });
  }

  // A recorded submission is its own activity, even when no event exists.
  for (const application of applications) {
    if (!application.appliedAt) continue;
    rows.push({
      date: isoDay(application.appliedAt),
      kind: "APPLIED",
      jobTitle: application.job.title,
      company: application.job.company,
      location: application.job.location ?? "",
      status: application.status,
      source: application.job.source?.name ?? "",
      fitScore: application.job.matches[0]?.score != null ? String(application.job.matches[0].score) : "",
      note: "",
    });
  }

  rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  const totals: ActivityReport["totals"] = {
    DISCOVERED: 0,
    ASSESSED: 0,
    SHORTLISTED: 0,
    PREPARED: 0,
    APPLIED: 0,
    INTERVIEW: 0,
    OFFER: 0,
    REJECTED: 0,
    WITHDRAWN: 0,
    total: rows.length,
  };
  for (const row of rows) totals[row.kind] += 1;

  return {
    from: isoDay(from),
    to: isoDay(to),
    generatedAt: new Date().toISOString(),
    totals,
    rows,
  };
}

/** Escape a CSV field: wrap in quotes and double internal quotes. */
/**
 * One CSV cell. Job titles, companies and locations come from third-party job
 * feeds, so a value such as `=HYPERLINK(...)` must not run as a formula when the
 * file is opened in a spreadsheet: cells that start with a formula trigger
 * (= + - @ tab CR) get a leading apostrophe (OWASP "CSV injection").
 */
export function csvField(value: string): string {
  const neutralized = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  const needsQuotes = /[",\n\r]/.test(neutralized);
  const escaped = neutralized.replace(/"/g, '""');
  return needsQuotes ? `"${escaped}"` : escaped;
}

const HEADERS = ["Date", "Activity", "Job title", "Company", "Location", "Status", "Source", "Fit score", "Note"];

/** Render the report as CSV. */
export function reportToCsv(report: ActivityReport): string {
  const lines: string[] = [];
  lines.push(HEADERS.join(","));
  for (const row of report.rows) {
    lines.push(
      [row.date, row.kind, row.jobTitle, row.company, row.location, row.status, row.source, row.fitScore, row.note]
        .map((v) => csvField(v))
        .join(",")
    );
  }
  return `${lines.join("\r\n")}\r\n`;
}