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

const KIND_TONE: Record<string, "neutral" | "primary" | "success" | "warning" | "danger"> = {
  DISCOVERED: "neutral",
  ASSESSED: "primary",
  SHORTLISTED: "primary",
  PREPARED: "success",
  APPLIED: "success",
  INTERVIEW: "warning",
  OFFER: "success",
  REJECTED: "danger",
  WITHDRAWN: "neutral",
};

function humanize(value: string): string {
  const s = value.replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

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
    <div className="space-y-3">
      <Header
        title="Reports"
        description="Job-search activity from your recorded data. Export a CSV for external reporting."
        className="mb-2"
      />

      <Section
        card
        title="Date range"
        description="All figures come from persisted records in your workspace."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="default" onClick={loadReport} loading={loading} loadingText="Loading…">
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
          <p className="pb-2 text-[13px] text-muted-foreground">
            {report.totals.total} activit{report.totals.total === 1 ? "y" : "ies"} in range.
          </p>
        </div>
      </Section>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {TOTALS.map((t) => (
          <div key={t.key} className="flex flex-col gap-0.5 rounded-[12px] border border-border bg-card px-4 pb-3 pt-4 shadow-[var(--shadow)]">
            <dt className="text-[13px] font-medium text-muted-foreground">{t.label}</dt>
            <dd className="text-[28px] font-[650] leading-[1.2] tracking-[-0.03em] tabular-nums text-foreground">{report.totals[t.key]}</dd>
          </div>
        ))}
      </dl>

      <Section card flush title="Activity log" description={`${report.rows.length} entries, newest first.`}>
        <div className="relative overflow-x-auto">
          <table className="w-full border-collapse sm:min-w-[44rem]">
            <caption className="sr-only">Activity log</caption>
            <thead>
              <tr>
                <th scope="col" className="h-9 whitespace-nowrap border-b border-border bg-muted/40 px-3.5 text-left text-[12.5px] font-[550] text-muted-foreground">Date</th>
                <th scope="col" className="h-9 whitespace-nowrap border-b border-border bg-muted/40 px-3.5 text-left text-[12.5px] font-[550] text-muted-foreground">Activity</th>
                <th scope="col" className="h-9 whitespace-nowrap border-b border-border bg-muted/40 px-3.5 text-left text-[12.5px] font-[550] text-muted-foreground">Role</th>
                <th scope="col" className="h-9 whitespace-nowrap border-b border-border bg-muted/40 px-3.5 text-left text-[12.5px] font-[550] text-muted-foreground hidden md:table-cell">Company</th>
                <th scope="col" className="h-9 whitespace-nowrap border-b border-border bg-muted/40 px-3.5 text-left text-[12.5px] font-[550] text-muted-foreground hidden text-right sm:table-cell">Fit</th>
                <th scope="col" className="h-9 whitespace-nowrap border-b border-border bg-muted/40 px-3.5 text-left text-[12.5px] font-[550] text-muted-foreground hidden lg:table-cell">Source</th>
              </tr>
            </thead>
            <tbody>
              {report.rows.map((row, i) => (
                <tr key={`${row.date}-${row.kind}-${i}`} className="[&:last-child>td]:border-b-0">
                  <td className="h-11 border-b border-line-soft px-3.5 whitespace-nowrap text-[13px] tabular-nums text-muted-foreground">
                    {new Date(`${row.date}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                  </td>
                  <td className="h-11 border-b border-line-soft px-3.5">
                    <Badge variant={KIND_TONE[row.kind] ?? "neutral"}>{humanize(row.kind)}</Badge>
                  </td>
                  <td className="h-11 border-b border-line-soft px-3.5 max-w-[22rem] truncate font-[580] text-foreground">{row.jobTitle}</td>
                  <td className="h-11 border-b border-line-soft px-3.5 hidden text-[13px] text-text-2 md:table-cell">{row.company}</td>
                  <td className="h-11 border-b border-line-soft px-3.5 hidden text-right text-[13px] tabular-nums text-text-2 sm:table-cell">{row.fitScore || "—"}</td>
                  <td className="h-11 border-b border-line-soft px-3.5 hidden text-[12.5px] text-muted-foreground lg:table-cell">{row.source || "—"}</td>
                </tr>
              ))}
              {report.rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-10 text-center text-muted-foreground">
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