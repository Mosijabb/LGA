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
import { z } from "zod";

import { route } from "@/lib/api/handlers";
import { isoDate, parseQuery } from "@/lib/api/params";
import { appErrors } from "@/lib/errors/app-error";
import { buildActivityReport, reportToCsv } from "@/features/reports/activity-report";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const querySchema = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
  format: z.enum(["csv", "json"]).default("csv"),
});

export const GET = route(async ({ request, workspace }) => {
  const query = parseQuery(request, querySchema, "Use from/to as YYYY-MM-DD and format=csv|json.");
  const now = new Date();
  const from = query.from ? new Date(`${query.from}T00:00:00`) : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const to = query.to ? new Date(`${query.to}T00:00:00`) : now;
  // Make `to` inclusive of the whole day.
  to.setHours(23, 59, 59, 999);
  if (from > to) throw appErrors.validation("The start date must be on or before the end date.");

  const report = await buildActivityReport({
    workspaceId: workspace.workspaceId,
    from,
    to,
    prisma,
  });

  if (query.format === "json") {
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
