import { describe, expect, it } from "vitest";

import {
  DEFAULT_FILTERS,
  applyPipelineFilters,
  countByStage,
  nextActionFor,
  type PipelineRow,
} from "@/features/applications/pipeline";
import { APPLICATION_STATUSES } from "@/app/(app)/applications/status";

function row(overrides: Partial<PipelineRow> = {}): PipelineRow {
  return {
    id: "a1",
    status: "ASSESSED",
    jobTitle: "Backend Engineer",
    jobCompany: "Acme",
    jobLocation: "Stockholm",
    fitScore: 70,
    documentKinds: [],
    updatedAt: "2026-12-01T10:00:00.000Z",
    ...overrides,
  };
}

describe("countByStage", () => {
  it("reports every stage, including empty ones, so the pipeline header is complete", () => {
    const counts = countByStage([row({ status: "APPLIED" }), row({ status: "APPLIED" }), row({ status: "OFFER" })]);
    expect(Object.keys(counts).sort()).toEqual(APPLICATION_STATUSES.map((s) => s.id).sort());
    expect(counts.APPLIED).toBe(2);
    expect(counts.OFFER).toBe(1);
    expect(counts.INTERVIEW).toBe(0);
  });
});

describe("applyPipelineFilters", () => {
  const rows = [
    row({ id: "1", jobTitle: "Data Engineer", jobCompany: "Zeta", fitScore: 90, status: "READY_TO_APPLY", documentKinds: ["TAILORED_CV", "COVER_LETTER"], updatedAt: "2026-12-01T00:00:00.000Z" }),
    row({ id: "2", jobTitle: "Frontend Dev", jobCompany: "Acme", fitScore: 40, status: "ASSESSED", documentKinds: [], updatedAt: "2026-12-03T00:00:00.000Z" }),
    row({ id: "3", jobTitle: "Platform Engineer", jobCompany: "Beta", fitScore: null, status: "DISCOVERED", documentKinds: ["TAILORED_CV"], updatedAt: "2026-12-02T00:00:00.000Z" }),
  ];

  it("returns everything with default filters, newest first", () => {
    const out = applyPipelineFilters(rows, DEFAULT_FILTERS, "updated");
    expect(out.map((r) => r.id)).toEqual(["2", "3", "1"]);
  });

  it("filters by stage", () => {
    const out = applyPipelineFilters(rows, { ...DEFAULT_FILTERS, status: "ASSESSED" }, "updated");
    expect(out.map((r) => r.id)).toEqual(["2"]);
  });

  it("filters by minimum fit and excludes unassessed rows when a threshold is set", () => {
    const out = applyPipelineFilters(rows, { ...DEFAULT_FILTERS, minFit: 60 }, "updated");
    expect(out.map((r) => r.id)).toEqual(["1"]);
  });

  it("filters by document completeness in both directions", () => {
    const complete = applyPipelineFilters(rows, { ...DEFAULT_FILTERS, documents: "COMPLETE" }, "updated");
    expect(complete.map((r) => r.id)).toEqual(["1"]);
    const missing = applyPipelineFilters(rows, { ...DEFAULT_FILTERS, documents: "MISSING" }, "updated");
    expect(missing.map((r) => r.id).sort()).toEqual(["2", "3"]);
  });

  it("searches role, company and location, case-insensitively", () => {
    expect(applyPipelineFilters(rows, { ...DEFAULT_FILTERS, search: "  ZETA " }, "updated").map((r) => r.id)).toEqual(["1"]);
    expect(applyPipelineFilters(rows, { ...DEFAULT_FILTERS, search: "platform" }, "updated").map((r) => r.id)).toEqual(["3"]);
  });

  it("sorts by fit descending with unassessed rows last", () => {
    const out = applyPipelineFilters(rows, DEFAULT_FILTERS, "fit");
    expect(out.map((r) => r.id)).toEqual(["1", "2", "3"]);
  });

  it("preserves extra fields on the row type (generic, not narrowed)", () => {
    const withJob = rows.map((r) => ({ ...r, jobId: `job-${r.id}` }));
    const out = applyPipelineFilters(withJob, DEFAULT_FILTERS, "company");
    expect(out[0]).toHaveProperty("jobId");
  });
});

describe("nextActionFor", () => {
  it("only offers document preparation when the fit meets the workspace threshold", () => {
    expect(nextActionFor(row({ status: "ASSESSED", fitScore: 70 }), 60)).toBe("Prepare CV and cover letter");
    expect(nextActionFor(row({ status: "ASSESSED", fitScore: 55 }), 60)).toBe("Review fit or skip");
  });

  it("uses the workspace threshold, not a hard-coded one", () => {
    expect(nextActionFor(row({ status: "ASSESSED", fitScore: 70 }), 80)).toBe("Review fit or skip");
  });

  it("asks for documents when a ready application is missing one", () => {
    expect(nextActionFor(row({ status: "READY_TO_APPLY", documentKinds: ["TAILORED_CV"] }), 60)).toBe(
      "Prepare documents before applying"
    );
  });

  it("never claims an application was submitted", () => {
    const actions = APPLICATION_STATUSES.map((s) =>
      nextActionFor(row({ status: s.id, documentKinds: ["TAILORED_CV", "COVER_LETTER"] }), 60)
    ).join(" | ");
    expect(actions).not.toMatch(/submitted|sent/i);
  });
});
