"use client";

// ---------------------------------------------------------------------------
// Fit assessments: scores, explanations and preparation actions
// ---------------------------------------------------------------------------
// Every discovered job that has been assessed is listed with its 0-100 fit score,
// the matching qualifications, the missing requirements and the reasons. Jobs
// that meet the workspace threshold can be prepared into Ready to Apply.
import Link from "next/link";
import { useState } from "react";
import { Section } from "@/components/layout/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState } from "@/components/feedback/empty-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/lib/feedback/toast";
import { assessJob, prepareJob } from "@/features/job-discovery/job-actions";
import { Target } from "lucide-react";

export interface MatchRowView {
  id: string;
  jobId: string;
  jobTitle: string;
  jobCompany: string;
  jobLocation: string | null;
  sourceUrl: string | null;
  score: number;
  band: string;
  matched: string[];
  missing: string[];
  concerns: string[];
  reasons: string[];
  applicationId: string | null;
  applicationStatus: string | null;
  computedAt: string;
}

const BAND_VARIANT: Record<string, "neutral" | "primary" | "success" | "warning" | "danger"> = {
  STRONG: "success",
  GOOD: "primary",
  POSSIBLE: "warning",
  POOR: "neutral",
};

type ScopeFilter = "ALL" | "QUALIFIES" | "BELOW";

export function MatchesClient({
  initialRows,
  minFitScore,
}: {
  initialRows: MatchRowView[];
  minFitScore: number;
}) {
  const [rows, setRows] = useState<MatchRowView[]>(initialRows);
  const [scope, setScope] = useState<ScopeFilter>("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(initialRows[0]?.id ?? null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const visible = rows.filter((r) => {
    if (scope === "QUALIFIES") return r.score >= minFitScore;
    if (scope === "BELOW") return r.score < minFitScore;
    return true;
  });
  const selected = rows.find((r) => r.id === selectedId) ?? null;

  async function handlePrepare(row: MatchRowView) {
    setBusyId(row.id);
    const result = await prepareJob(row.jobId);
    setBusyId(null);
    if (result.ok) {
      setRows((prev) =>
        prev.map((r) =>
          r.id === row.id ? { ...r, applicationId: result.applicationId ?? r.applicationId, applicationStatus: "READY_TO_APPLY" } : r
        )
      );
      toast.success(result.message);
    } else {
      toast.error(result.message);
    }
  }

  async function handleReassess(row: MatchRowView) {
    setBusyId(row.id);
    const result = await assessJob(row.jobId);
    setBusyId(null);
    if (result.ok) toast.success(result.message);
    else toast.error(result.message);
  }

  return (
    <div className="space-y-6">
      <Section
        title="Fit assessments"
        description={`${visible.length} shown · minimum fit score ${minFitScore} (change it in Settings)`}
        actions={
          <Select value={scope} onValueChange={(v) => setScope(v as ScopeFilter)}>
            <SelectTrigger id="fit-scope" className="w-52" aria-label="Filter assessments">
              <SelectValue>
                {scope === "ALL" ? "All assessments" : scope === "QUALIFIES" ? "Meets threshold" : "Below threshold"}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All assessments</SelectItem>
              <SelectItem value="QUALIFIES">Meets threshold</SelectItem>
              <SelectItem value="BELOW">Below threshold</SelectItem>
            </SelectContent>
          </Select>
        }
      >
        {visible.length === 0 ? (
          <EmptyState
            icon={<Target className="size-6" aria-hidden />}
            title="No fit assessments yet"
            description="Discover jobs first. Each discovered job is scored against your Master CV automatically."
            action={
              <Button asChild variant="outline">
                <Link href="/discover">Go to Discover Jobs</Link>
              </Button>
            }
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-5">
            <div className="rounded-md border border-border bg-surface overflow-hidden lg:col-span-3">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-secondary text-left text-xs text-muted-foreground">
                    <th className="px-4 py-3 font-medium">Role</th>
                    <th className="px-4 py-3 font-medium text-right">Score</th>
                    <th className="px-4 py-3 font-medium text-right">Band</th>
                    <th className="px-4 py-3 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedId(row.id)}
                      aria-selected={row.id === selectedId}
                      className={`border-b border-border cursor-pointer transition-colors hover:bg-surface-secondary/50 ${row.id === selectedId ? "bg-surface-secondary/60" : ""}`}
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium">{row.jobTitle}</div>
                        <div className="text-xs text-muted-foreground">{row.jobCompany}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">{row.score}</td>
                      <td className="px-4 py-3 text-right">
                        <Badge variant={BAND_VARIANT[row.band] ?? "neutral"}>{row.band}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-muted-foreground">
                        {row.applicationStatus ? row.applicationStatus.replace(/_/g, " ") : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="lg:col-span-2">
              {selected ? (
                <AssessmentDetail
                  row={selected}
                  minFitScore={minFitScore}
                  busy={busyId === selected.id}
                  onPrepare={() => handlePrepare(selected)}
                  onReassess={() => handleReassess(selected)}
                />
              ) : null}
            </div>
          </div>
        )}
      </Section>
    </div>
  );
}

function AssessmentDetail({
  row,
  minFitScore,
  busy,
  onPrepare,
  onReassess,
}: {
  row: MatchRowView;
  minFitScore: number;
  busy: boolean;
  onPrepare: () => void;
  onReassess: () => void;
}) {
  const qualifies = row.score >= minFitScore;
  const prepared = row.applicationStatus === "READY_TO_APPLY" || row.applicationStatus === "APPLIED";
  return (
    <Card>
      <CardBody className="space-y-4">
        <div>
          <h3 className="text-lg font-semibold text-foreground">{row.jobTitle}</h3>
          <p className="text-sm text-muted-foreground">{row.jobCompany}{row.jobLocation ? ` · ${row.jobLocation}` : ""}</p>
        </div>
        <p>
          <span className="text-3xl font-bold">{row.score}</span>
          <span className="text-sm text-muted-foreground"> / 100 · {row.band}</span>
        </p>
        <p className="text-sm text-muted-foreground">
          {qualifies
            ? `Meets your minimum fit score of ${minFitScore}.`
            : `Below your minimum fit score of ${minFitScore}, so it is not prepared automatically.`}
        </p>
        <ExplainList title="Matching qualifications" items={row.matched} empty="None identified." />
        <ExplainList title="Missing requirements" items={row.missing} empty="None identified." />
        <ExplainList title="Concerns" items={row.concerns} empty="None." />
        <ExplainList title="Reasons for the score" items={row.reasons} empty="No explanation recorded." />
        <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
          {prepared && row.applicationId ? (
            <Button asChild>
              <Link href={`/applications/${row.applicationId}`}>Open application</Link>
            </Button>
          ) : (
            <Button onClick={onPrepare} disabled={!qualifies || busy} loading={busy} loadingText="Preparing…">
              Prepare application
            </Button>
          )}
          <Button variant="outline" onClick={onReassess} disabled={busy}>
            Re-assess
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}

function ExplainList({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">{title}</h4>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {items.map((item, i) => (
            <li key={`${item}-${i}`}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
