// ---------------------------------------------------------------------------
// GET /api/reports/export
// ---------------------------------------------------------------------------
// Exports job-search activity as CSV for a date range, generated from the
// persisted records (never inferred from AI conversations). The CSV is a clean,
// flat activity log suitable for external reporting (e.g. Arbetsförmedlingen).
//
// Query: ?from=YYYY-MM-DD&to=YYYY-MM-DD&format=csv|json
import { NextResponse } from "next/server";

import { prisma } from "@/lib/db/prisma";
import { route } from "@/lib/api/handlers";
import { buildActivityReport, reportToCsv } from "@/features/reports/activity-report";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function parseDate(value: string | null, fallback: Date): Date {
  if (!value) return fallback;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

export const GET = route(async ({ request, workspace }) => {
  const { searchParams } = new URL(request.url);
  const now = new Date();
  const defaultFrom = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const from = parseDate(searchParams.get("from"), defaultFrom);
  const to = parseDate(searchParams.get("to"), now);
  // Make `to` inclusive of the whole day.
  to.setHours(23, 59, 59, 999);

  const report = await buildActivityReport({
    workspaceId: workspace.workspaceId,
    from,
    to,
    prisma,
  });

  const format = searchParams.get("format") ?? "csv";
  if (format === "json") {
    return NextResponse.json({ success: true, data: report });
  }

  const csv = reportToCsv(report);
  const filename = `lga-activity-${from.toISOString().slice(0, 10)}-to-${to.toISOString().slice(0, 10)}.csv`;
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
});
