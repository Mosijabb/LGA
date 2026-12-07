import { describe, expect, it } from "vitest";

import { csvField, reportToCsv, type ActivityReport } from "@/features/reports/activity-report";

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

  it("neutralizes spreadsheet formulas from third-party job data (CSV injection)", () => {
    const hostile: ActivityReport = {
      ...report,
      rows: [
        {
          ...report.rows[0]!,
          jobTitle: '=HYPERLINK("https://evil.example","Click")',
          company: "+cmd|' /C calc'!A0",
          location: "@SUM(1+1)",
          note: "-2+3",
        },
      ],
    };
    const line = reportToCsv(hostile).trim().split("\r\n")[1]!;
    // Every hostile cell starts with an apostrophe, so it is text, not a formula.
    expect(line).toContain(`"'=HYPERLINK(""https://evil.example"",""Click"")"`);
    expect(line).toContain("'+cmd|' /C calc'!A0");
    expect(line).toContain("'@SUM(1+1)");
    expect(line).toContain("'-2+3");
  });

  it("leaves ordinary values (dates, scores, text) untouched", () => {
    expect(csvField("2026-01-10")).toBe("2026-01-10");
    expect(csvField("82")).toBe("82");
    expect(csvField("Senior Engineer")).toBe("Senior Engineer");
    expect(csvField("\tTabbed")).toBe("'\tTabbed");
  });
});
