// ---------------------------------------------------------------------------
// Application pipeline view model (pure)
// ---------------------------------------------------------------------------
// Turns raw application rows into what the Applications workspace needs: stage
// grouping, filtering, sorting and a single, honest "next action" per row. No I/O
// lives here, so the rules are unit-tested directly.
import { APPLICATION_STATUSES, statusLabel } from "@/app/applications/status";
import { meetsFitThreshold } from "./threshold";

export type BadgeTone = "neutral" | "primary" | "success" | "warning" | "danger";

/** Visual tone per stage, shared by the table, the pipeline and the side panel. */
export const STATUS_TONE: Record<string, BadgeTone> = {
  DISCOVERED: "neutral",
  AWAITING_ASSESSMENT: "neutral",
  ASSESSED: "primary",
  SHORTLISTED: "primary",
  PREPARING_APPLICATION: "success",
  AWAITING_APPROVAL: "warning",
  READY_TO_APPLY: "success",
  APPLIED: "primary",
  INTERVIEW: "warning",
  OFFER: "success",
  REJECTED: "danger",
  WITHDRAWN: "neutral",
  ARCHIVED: "neutral",
};

/** The stages shown as columns on the pipeline board, in funnel order. */
export const PIPELINE_STAGES = [
  "DISCOVERED",
  "AWAITING_ASSESSMENT",
  "ASSESSED",
  "SHORTLISTED",
  "PREPARING_APPLICATION",
  "AWAITING_APPROVAL",
  "READY_TO_APPLY",
  "APPLIED",
  "INTERVIEW",
  "OFFER",
  "REJECTED",
  "WITHDRAWN",
] as const;

export interface PipelineRow {
  id: string;
  status: string;
  jobTitle: string;
  jobCompany: string;
  jobLocation: string | null;
  fitScore: number | null;
  documentKinds: string[];
  updatedAt: string;
}

/** The single next step the user should take for a row. Never claims an action happened. */
export function nextActionFor(
  row: Pick<PipelineRow, "status" | "fitScore" | "documentKinds">,
  minFitScore: number
): string {
  const hasDocuments = row.documentKinds.includes("TAILORED_CV") && row.documentKinds.includes("COVER_LETTER");
  const fitAboveThreshold = row.fitScore !== null && meetsFitThreshold(row.fitScore, minFitScore);
  switch (row.status) {
    case "DISCOVERED":
    case "AWAITING_ASSESSMENT":
      return "Assess fit against your Master CV";
    case "ASSESSED":
      return fitAboveThreshold ? "Prepare CV and cover letter" : "Review fit or skip";
    case "SHORTLISTED":
      return fitAboveThreshold ? "Prepare CV and cover letter" : "Review fit or re-assess";
    case "PREPARING_APPLICATION":
      return "Generating tailored documents...";
    case "AWAITING_APPROVAL":
      return "Awaiting your approval to submit";
    case "READY_TO_APPLY":
      return hasDocuments ? "Review documents, then apply on the employer site" : "Prepare documents before applying";
    case "APPLIED":
      return "Wait for a response, then log it";
    case "INTERVIEW":
      return "Prepare for the next round";
    case "OFFER":
      return "Decide and respond to the offer";
    case "REJECTED":
    case "WITHDRAWN":
    case "ARCHIVED":
      return "No action needed";
    default:
      return "Review this application";
  }
}

/** Counts per stage for the pipeline header (every stage present, zero when empty). */
export function countByStage(rows: readonly Pick<PipelineRow, "status">[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const stage of APPLICATION_STATUSES) counts[stage.id] = 0;
  for (const row of rows) counts[row.status] = (counts[row.status] ?? 0) + 1;
  return counts;
}

export type SortKey = "updated" | "fit" | "company" | "title";

export interface PipelineFilters {
  search: string;
  status: string; // "ALL" or a stage id
  minFit: number | null; // null = any
  documents: "ALL" | "COMPLETE" | "MISSING";
}

export const DEFAULT_FILTERS: PipelineFilters = { search: "", status: "ALL", minFit: null, documents: "ALL" };

/** Filter then sort. Pure and stable, so the table and the board always agree. */
export function applyPipelineFilters<T extends PipelineRow>(
  rows: readonly T[],
  filters: PipelineFilters,
  sort: SortKey
): T[] {
  const term = filters.search.trim().toLowerCase();
  const filtered = rows.filter((row) => {
    if (filters.status !== "ALL" && row.status !== filters.status) return false;
    if (filters.minFit !== null && (row.fitScore === null || row.fitScore < filters.minFit)) return false;
    if (filters.documents !== "ALL") {
      const complete = row.documentKinds.includes("TAILORED_CV") && row.documentKinds.includes("COVER_LETTER");
      if (filters.documents === "COMPLETE" && !complete) return false;
      if (filters.documents === "MISSING" && complete) return false;
    }
    if (term) {
      const haystack = `${row.jobTitle} ${row.jobCompany} ${row.jobLocation ?? ""}`.toLowerCase();
      if (!haystack.includes(term)) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (sort) {
      case "fit":
        return (b.fitScore ?? -1) - (a.fitScore ?? -1);
      case "company":
        return a.jobCompany.localeCompare(b.jobCompany);
      case "title":
        return a.jobTitle.localeCompare(b.jobTitle);
      case "updated":
      default:
        return b.updatedAt.localeCompare(a.updatedAt);
    }
  });
}

export { statusLabel };
