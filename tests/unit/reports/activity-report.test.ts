import { describe, expect, it } from "vitest";

import { reportToCsv, type ActivityReport } from "@/features/reports/activity-report";

const report: ActivityReport = {
  from: "2026-01-01",
  to: "2026-01-31",
  generatedAt: "2026-02-01T00:00:00.000Z",
  totals: {
    DISCOVERED: 2,
    ASSESSED: 1,
    SHORTLISTED: 0,
    PREPARED: 0,
    APPLIED: 1,
    INTERVIEW: 0,
    OFFER: 0,
    REJECTED: 0,
    WITHDRAWN: 0,
    total: 4,
  },
  rows: [
    { date: "2026-01-10", kind: "APPLIED", jobTitle: "Engineer", company: "Acme", location: "Remote", status: "APPLIED", source: "Greenhouse", fitScore: "82", note: "" },
    { date: "2026-01-05", kind: "ASSESSED", jobTitle: "Data, Scientist", company: "Globex", location: "", status: "ASSESSED", source: "Lever", fitScore: "70", note: 'scored "high"' },
  ],
};

describe("reportToCsv", () => {
  it("writes a header row followed by one row per activity", () => {
    const csv = reportToCsv(report);
    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe("Date,Activity,Job title,Company,Location,Status,Source,Fit score,Note");
  });

  it("quotes fields that contain commas or quotes", () => {
    const csv = reportToCsv(report);
    // "Data, Scientist" must be quoted so it stays one column.
    expect(csv).toContain('"Data, Scientist"');
    // Internal quotes are doubled and the whole field is quoted.
    expect(csv).toContain('"scored ""high"""');
  });

  it("handles an empty report", () => {
    const empty: ActivityReport = { ...report, rows: [], totals: { ...report.totals, total: 0 } };
    const csv = reportToCsv(empty);
    expect(csv.trim().split("\r\n")).toHaveLength(1);
  });
});
