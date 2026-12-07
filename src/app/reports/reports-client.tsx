"use client";

// ---------------------------------------------------------------------------
// Reports: activity summary for a date range with CSV export
// ---------------------------------------------------------------------------
// The table is generated from persisted records via /api/reports/export. The
// CSV is a clean activity log suitable for external reporting.
import { useState } from "react";
import { Download, RefreshCw } from "lucide-react";

import { Header } from "@/components/layout/header";
import { Section } from "@/components/layout/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/lib/feedback/toast";
import type { ActivityReport } from "@/features/reports/activity-report";

export interface ReportsClientProps {
  initialReport: ActivityReport;
  defaultFrom: string;
  defaultTo: string;
}

const TOTALS: Array<{ key: keyof ActivityReport["totals"]; label: string }> = [
  { key: "DISCOVERED", label: "Jobs discovered" },
  { key: "ASSESSED", label: "Jobs assessed" },
  { key: "SHORTLISTED", label: "Shortlisted" },
  { key: "PREPARED", label: "Applications prepared" },
  { key: "APPLIED", label: "Applications submitted" },
  { key: "INTERVIEW", label: "Interviews" },
  { key: "OFFER", label: "Offers" },
  { key: "REJECTED", label: "Rejections" },
];

export function ReportsClient({ initialReport, defaultFrom, defaultTo }: ReportsClientProps) {
  const [report, setReport] = useState<ActivityReport>(initialReport);
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [loading, setLoading] = useState(false);

  async function loadReport() {
    setLoading(true);
    try {
      const res = await fetch(`/api/reports/export?from=${from}&to=${to}&format=json`);
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.data) throw new Error(body?.error?.message ?? "Failed to load the report.");
      setReport(body.data as ActivityReport);
      toast.success("Report updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load the report.");
    } finally {
      setLoading(false);
    }
  }

  const csvUrl = `/api/reports/export?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&format=csv`;

  return (
    <div className="space-y-6">
      <Header
        title="Reports"
        description="Job-search activity from your recorded data. Export a CSV for external reporting."
      />

      <Section
        title="Date range"
        description="All figures come from persisted records in your workspace."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={loadReport} loading={loading} loadingText="Loading…">
              <RefreshCw className="size-4" aria-hidden /> Apply
            </Button>
            <Button asChild>
              <a href={csvUrl} download>
                <Download className="size-4" aria-hidden /> Export CSV
              </a>
            </Button>
          </div>
        }
      >
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-2">
            <Label htmlFor="report-from">From</Label>
            <Input id="report-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-44" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="report-to">To</Label>
            <Input id="report-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-44" />
          </div>
          <p className="text-sm text-muted-foreground">
            {report.totals.total} activit{report.totals.total === 1 ? "y" : "ies"} in range.
          </p>
        </div>
      </Section>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {TOTALS.map((t) => (
          <div key={t.key} className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-4 shadow-card">
            <dt className="text-sm font-medium text-muted-foreground">{t.label}</dt>
            <dd className="text-3xl font-semibold tabular-nums tracking-tight text-foreground">{report.totals[t.key]}</dd>
          </div>
        ))}
      </dl>

      <Section title="Activity log" description={`${report.rows.length} entries, newest first.`}>
        <div className="relative overflow-x-auto rounded-md border border-border bg-surface">
          <table className="w-full min-w-[44rem] text-sm">
            <caption className="sr-only">Activity log</caption>
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th scope="col" className="px-3 py-2 font-medium">Date</th>
                <th scope="col" className="px-3 py-2 font-medium">Activity</th>
                <th scope="col" className="px-3 py-2 font-medium">Role</th>
                <th scope="col" className="px-3 py-2 font-medium">Company</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Fit</th>
                <th scope="col" className="px-3 py-2 font-medium">Source</th>
              </tr>
            </thead>
            <tbody>
              {report.rows.map((row, i) => (
                <tr key={`${row.date}-${row.kind}-${i}`} className="border-b border-border last:border-b-0">
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums text-muted-foreground">{row.date}</td>
                  <td className="px-3 py-2">
                    <Badge variant="neutral">{row.kind.replace(/_/g, " ")}</Badge>
                  </td>
                  <td className="max-w-[20rem] truncate px-3 py-2 font-medium text-foreground">{row.jobTitle}</td>
                  <td className="px-3 py-2 text-muted-foreground">{row.company}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{row.fitScore || "—"}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{row.source || "—"}</td>
                </tr>
              ))}
              {report.rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-10 text-center text-sm text-muted-foreground">
                    No activity in this range. Adjust the dates or run discovery.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}