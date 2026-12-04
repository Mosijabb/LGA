"use client";

// ---------------------------------------------------------------------------
// Applications dashboard: pipeline tracking and status changes
// ---------------------------------------------------------------------------
// Every stage is shown, including Discovered, Assessed, Ready to Apply, Applied,
// Interview, Rejected and Withdrawn. Status changes persist through the API and
// are recorded as history on the application detail page.
import Link from "next/link";
import { useState } from "react";
import { Header } from "@/components/layout/header";
import { Section } from "@/components/layout/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/feedback/empty-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { toast } from "@/lib/feedback/toast";
import { Briefcase } from "lucide-react";

export const APPLICATION_STATUSES = [
  { id: "DISCOVERED", label: "Discovered" },
  { id: "ASSESSED", label: "Assessed" },
  { id: "READY_TO_APPLY", label: "Ready to Apply" },
  { id: "APPLIED", label: "Applied" },
  { id: "ASSESSMENT", label: "Assessment" },
  { id: "INTERVIEW", label: "Interview" },
  { id: "OFFER", label: "Offer" },
  { id: "REJECTED", label: "Rejected" },
  { id: "WITHDRAWN", label: "Withdrawn" },
  { id: "ARCHIVED", label: "Archived" },
] as const;

const STATUS_VARIANT: Record<string, "neutral" | "primary" | "success" | "warning" | "danger"> = {
  DISCOVERED: "neutral",
  ASSESSED: "primary",
  READY_TO_APPLY: "success",
  APPLIED: "primary",
  ASSESSMENT: "primary",
  INTERVIEW: "warning",
  OFFER: "success",
  REJECTED: "danger",
  WITHDRAWN: "neutral",
  ARCHIVED: "neutral",
};

export interface ApplicationRowView {
  id: string;
  status: string;
  jobId: string;
  jobTitle: string;
  jobCompany: string;
  jobLocation: string | null;
  fitScore: number | null;
  documentKinds: string[];
  updatedAt: string;
}

export function statusLabel(status: string): string {
  return APPLICATION_STATUSES.find((s) => s.id === status)?.label ?? status;
}

export function ApplicationsClient({ initialApplications }: { initialApplications: ApplicationRowView[] }) {
  const [applications, setApplications] = useState<ApplicationRowView[]>(initialApplications);
  const [filter, setFilter] = useState<string>("ALL");
  const [busyId, setBusyId] = useState<string | null>(null);

  const visible = filter === "ALL" ? applications : applications.filter((a) => a.status === filter);
  const counts = APPLICATION_STATUSES.map((s) => ({
    ...s,
    count: applications.filter((a) => a.status === s.id).length,
  }));

  async function changeStatus(app: ApplicationRowView, status: string) {
    if (status === app.status) return;
    setBusyId(app.id);
    try {
      const res = await fetch("/api/applications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId: app.id, status }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message ?? "Failed to update status.");
      setApplications((prev) =>
        prev.map((a) => (a.id === app.id ? { ...a, status, updatedAt: new Date().toISOString() } : a))
      );
      toast.success(`Moved to ${statusLabel(status)}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update status.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <Header title="Applications" description="Track every opportunity from discovery to offer." />

      <Section title="Pipeline" description="Counts for each stage. Choose a stage to filter the list.">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
          <Button size="sm" variant={filter === "ALL" ? "primary" : "outline"} onClick={() => setFilter("ALL")} aria-pressed={filter === "ALL"}>
            All ({applications.length})
          </Button>
          {counts.map((s) => (
            <Button
              key={s.id}
              size="sm"
              variant={filter === s.id ? "primary" : "outline"}
              onClick={() => setFilter(s.id)}
              aria-pressed={filter === s.id}
            >
              {s.label} ({s.count})
            </Button>
          ))}
        </div>
      </Section>

      <Section title="Applications" description={`${visible.length} shown`}>
        {visible.length === 0 ? (
          <EmptyState
            icon={<Briefcase className="size-6" aria-hidden />}
            title="No applications here yet"
            description="Discover jobs and assess them. Jobs that meet your fit threshold are prepared automatically and appear as Ready to Apply."
            action={
              <Button asChild variant="outline">
                <Link href="/discover">Go to Discover Jobs</Link>
              </Button>
            }
          />
        ) : (
          <div className="rounded-md border border-border bg-surface overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-secondary text-left text-xs text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Company</th>
                  <th className="px-4 py-3 font-medium text-right">Fit</th>
                  <th className="px-4 py-3 font-medium">Documents</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Updated</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((app) => (
                  <tr key={app.id} className="border-b border-border">
                    <td className="px-4 py-3 font-medium">
                      <Link href={`/applications/${app.id}`} className="text-primary underline-offset-4 hover:underline">
                        {app.jobTitle}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{app.jobCompany}</td>
                    <td className="px-4 py-3 text-right font-medium">{app.fitScore ?? "—"}</td>
                    <td className="px-4 py-3">
                      {app.documentKinds.includes("TAILORED_CV") && app.documentKinds.includes("COVER_LETTER") ? (
                        <Badge variant="success">CV + letter</Badge>
                      ) : app.documentKinds.length > 0 ? (
                        <Badge variant="warning">Partial</Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">None</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Badge variant={STATUS_VARIANT[app.status] ?? "neutral"}>{statusLabel(app.status)}</Badge>
                        <Label htmlFor={`status-${app.id}`} className="sr-only">
                          Change status for {app.jobTitle}
                        </Label>
                        <Select
                          value={app.status}
                          onValueChange={(v) => changeStatus(app, v)}
                          disabled={busyId === app.id}
                        >
                          <SelectTrigger id={`status-${app.id}`} className="h-8 w-40">
                            <SelectValue>{statusLabel(app.status)}</SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {APPLICATION_STATUSES.map((s) => (
                              <SelectItem key={s.id} value={s.id}>
                                {s.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-muted-foreground">
                      {new Date(app.updatedAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}
