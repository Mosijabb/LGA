"use client";

// ---------------------------------------------------------------------------
// Application detail: fit explanation, history, documents and status
// ---------------------------------------------------------------------------
// Shows why a job scored as it did, every status change, and the latest version
// of the tailored CV and cover letter. Documents can be edited (saved as a new
// version) and downloaded as PDF or Markdown. Each document shows the result of
// the document checks (facts against the Master CV, prohibited phrases, markup
// artefacts). Nothing is submitted: applying is a manual step.
import { useState } from "react";
import { Section } from "@/components/layout/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { fitTone } from "@/components/ui/fit-meter";
import { STATUS_TONE } from "@/features/applications/pipeline";
import { AlertCircle, AlertTriangle, Download, ExternalLink, FileText, Pencil } from "lucide-react";
import { toast } from "@/lib/feedback/toast";
import { APPLICATION_STATUSES, statusLabel } from "../applications-client";

export interface ApplicationDetailView {
  id: string;
  status: string;
  note: string | null;
  sourceUrl: string | null;
  appliedAt: string | null;
  job: { id: string; title: string; company: string; location: string | null; description: string };
  assessment: {
    score: number;
    band: string;
    matched: string[];
    missing: string[];
    concerns: string[];
    reasons: string[];
  } | null;
  events: Array<{ id: string; fromStatus: string | null; toStatus: string; note: string | null; createdAt: string }>;
  documents: Array<{
    id: string;
    kind: string;
    version: number;
    versionCount: number;
    title: string;
    content: string;
    updatedAt: string;
    /** Document checks against the current Master CV (null for unknown kinds). */
    checks: DocumentChecksView | null;
  }>;
}

export interface DocumentChecksView {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

const KIND_LABEL: Record<string, string> = {
  TAILORED_CV: "Tailored CV",
  COVER_LETTER: "Cover letter",
};

export function ApplicationDetailClient({ initial }: { initial: ApplicationDetailView }) {
  const [detail, setDetail] = useState<ApplicationDetailView>(initial);
  const [status, setStatus] = useState<string>(initial.status);
  const [savingStatus, setSavingStatus] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [savingDoc, setSavingDoc] = useState(false);

  async function updateStatus(next: string) {
    setStatus(next);
    setSavingStatus(true);
    try {
      const res = await fetch("/api/applications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId: detail.id, status: next }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message ?? "Failed to update status.");
      setDetail((prev) => ({
        ...prev,
        status: next,
        events: [
          ...prev.events,
          {
            id: `local-${Date.now()}`,
            fromStatus: prev.status,
            toStatus: next,
            note: null,
            createdAt: new Date().toISOString(),
          },
        ],
      }));
      toast.success(`Status set to ${statusLabel(next)}.`);
    } catch (error) {
      setStatus(detail.status);
      toast.error(error instanceof Error ? error.message : "Failed to update status.");
    } finally {
      setSavingStatus(false);
    }
  }

  function startEdit(docId: string, content: string) {
    setEditing(docId);
    setDraft(content);
  }

  async function saveEdit(docId: string) {
    if (!draft.trim()) {
      toast.error("A document cannot be empty.");
      return;
    }
    setSavingDoc(true);
    try {
      const res = await fetch(`/api/applications/${detail.id}/documents/${docId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: draft }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message ?? "Failed to save the document.");
      const saved = body.data.document as {
        id: string;
        kind: string;
        version: number;
        title: string;
        content: string;
        updatedAt: string;
        checks: DocumentChecksView | null;
      };
      setDetail((prev) => ({
        ...prev,
        documents: prev.documents.map((d) =>
          d.kind === saved.kind
            ? {
                ...d,
                id: saved.id,
                version: saved.version,
                versionCount: saved.version,
                content: saved.content,
                updatedAt: saved.updatedAt,
                checks: saved.checks,
              }
            : d
        ),
      }));
      setEditing(null);
      toast.success(`Saved as version ${saved.version}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save the document.");
    } finally {
      setSavingDoc(false);
    }
  }

  const tone = STATUS_TONE[status] ?? "neutral";
  const fit = detail.assessment ? fitTone(detail.assessment.score) : null;

  return (
    <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-3">
        <Section card title="Documents" description="Latest version of each prepared document. Edits are saved as new versions.">
          {detail.documents.length === 0 ? (
            <p className="text-[13.5px] text-muted-foreground">
              No documents yet. They are prepared when the job meets your fit threshold.
            </p>
          ) : (
            <div className="space-y-3">
              {detail.documents.map((doc) => (
                <div key={doc.id} className="rounded border border-border bg-background">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-3.5 py-2.5">
                    <div className="flex items-center gap-2">
                      <FileText className="size-4 text-muted-foreground" aria-hidden />
                      <span className="font-[580] text-foreground">{KIND_LABEL[doc.kind] ?? doc.kind}</span>
                      <Badge variant="neutral">
                        v{doc.version} of {doc.versionCount}
                      </Badge>
                      <ChecksBadge checks={doc.checks} />
                    </div>
                    <div className="flex items-center gap-2">
                      <Button asChild variant="default" size="sm">
                        <a href={`/api/applications/${detail.id}/documents/${doc.id}/download?format=pdf`}>
                          <Download className="size-3.5" aria-hidden /> PDF
                        </a>
                      </Button>
                      <Button asChild variant="default" size="sm">
                        <a href={`/api/applications/${detail.id}/documents/${doc.id}/download`}>
                          <Download className="size-3.5" aria-hidden /> Markdown
                        </a>
                      </Button>
                      {editing === doc.id ? null : (
                        <Button variant="default" size="sm" onClick={() => startEdit(doc.id, doc.content)}>
                          <Pencil className="size-3.5" aria-hidden /> Edit
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="p-3.5">
                    <ChecksList checks={doc.checks} />
                    {editing === doc.id ? (
                      <div className="space-y-3">
                        <Label htmlFor={`doc-${doc.id}`}>Document (Markdown)</Label>
                        <Textarea
                          id={`doc-${doc.id}`}
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                          rows={18}
                          className="font-mono text-sm"
                        />
                        <div className="flex gap-2">
                          <Button onClick={() => saveEdit(doc.id)} loading={savingDoc} loadingText="Saving…">
                            Save as new version
                          </Button>
                          <Button variant="default" onClick={() => setEditing(null)} disabled={savingDoc}>
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <pre
                        tabIndex={0}
                        aria-label={`${KIND_LABEL[doc.kind] ?? doc.kind} preview`}
                        className="max-h-[32rem] overflow-auto whitespace-pre-wrap font-sans text-[13.5px] leading-relaxed text-text-2"
                      >
                        {doc.content}
                      </pre>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Section>

        <Section card title="Status history" description="Every stage change, oldest first.">
          {detail.events.length === 0 ? (
            <p className="text-[13.5px] text-muted-foreground">No history yet.</p>
          ) : (
            <ol className="relative space-y-3 pl-5 before:absolute before:bottom-1 before:left-[3px] before:top-1 before:w-px before:bg-border">
              {detail.events.map((e) => (
                <li key={e.id} className="relative text-[13.5px]">
                  <span
                    aria-hidden
                    className="absolute -left-5 top-[7px] size-2 rounded-full bg-primary shadow-[0_0_0_3px_var(--primary-soft)]"
                  />
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="text-foreground">
                      {e.fromStatus ? <span className="text-muted-foreground">{statusLabel(e.fromStatus)} → </span> : null}
                      <span className="font-[580]">{statusLabel(e.toStatus)}</span>
                    </span>
                    <time className="text-[12.5px] tabular-nums text-muted-foreground" dateTime={e.createdAt}>
                      {new Date(e.createdAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </time>
                  </div>
                  {e.note ? <p className="text-[12.5px] text-muted-foreground">{e.note}</p> : null}
                </li>
              ))}
            </ol>
          )}
        </Section>
      </div>

      <div className="min-w-0 space-y-3 lg:sticky lg:top-[68px]">
        <Section card title="Stage">
          <div className="space-y-3">
            <Badge variant={tone}>
              <i aria-hidden className="size-1.5 rounded-full bg-current" />
              {statusLabel(status)}
            </Badge>
            <div className="space-y-2">
              <Label htmlFor="detail-status">Move to stage</Label>
              <select
                id="detail-status"
                value={status}
                disabled={savingStatus}
                onChange={(e) => updateStatus(e.target.value)}
                className="sel block w-full"
              >
                {APPLICATION_STATUSES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </Section>

        <Section card title="Fit assessment" description="How this job matches your Master CV.">
          {detail.assessment ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3.5">
                <div
                  aria-hidden
                  className="grid size-16 flex-none place-items-center rounded-full"
                  style={{
                    background: `conic-gradient(${fit ? RING[fit] : "var(--primary)"} ${Math.min(100, Math.max(0, detail.assessment.score))}%, var(--border) 0)`,
                  }}
                >
                  <span className="grid size-[50px] place-items-center rounded-full bg-card text-[18px] font-[680] tracking-[-0.02em] text-foreground">
                    {detail.assessment.score}
                  </span>
                </div>
                <div>
                  <p className="text-[14.5px] font-semibold text-foreground">
                    {fit ? VERDICT[fit] : "Assessed"}
                    <span className="sr-only">, fit score {detail.assessment.score}</span>
                  </p>
                  <p className="text-[13px] text-muted-foreground">Band: {statusLabel(detail.assessment.band)}</p>
                </div>
              </div>
              <FitTags title="Matched" items={detail.assessment.matched} tone="ok" empty="None identified." />
              <FitTags title="Gaps to address" items={detail.assessment.missing} tone="gap" empty="None identified." />
              <FitList title="Concerns" items={detail.assessment.concerns} empty="None." />
              <FitList title="Why this score" items={detail.assessment.reasons} empty="No explanation recorded." />
            </div>
          ) : (
            <p className="text-[13.5px] text-muted-foreground">This job has not been assessed yet.</p>
          )}
        </Section>

        <Section card title="Job">
          <div className="space-y-3">
            {detail.sourceUrl ? (
              <Button asChild variant="default" className="w-full">
                <a href={detail.sourceUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="size-4" aria-hidden /> Open the original posting
                </a>
              </Button>
            ) : null}
            <p className="text-[12.5px] text-muted-foreground">
              LGA never submits anything. Apply on the employer&apos;s site after reviewing the documents.
            </p>
          </div>
        </Section>
      </div>
    </div>
  );
}

const RING = { success: "var(--success)", primary: "var(--primary)", warning: "var(--warning)" } as const;
const VERDICT = { success: "Strong fit", primary: "Good fit", warning: "Partial fit" } as const;

function checksLabel(checks: DocumentChecksView): string {
  if (checks.errors.length > 0) {
    return `${checks.errors.length} ${checks.errors.length === 1 ? "check" : "checks"} failed`;
  }
  if (checks.warnings.length > 0) return `${checks.warnings.length} to review`;
  return "Checks passed";
}

function ChecksBadge({ checks }: { checks: DocumentChecksView | null }) {
  if (!checks) return null;
  const variant = checks.errors.length > 0 ? "danger" : checks.warnings.length > 0 ? "warning" : "success";
  return <Badge variant={variant}>{checksLabel(checks)}</Badge>;
}

/** Failed checks and warnings for one document; nothing when all checks pass. */
function ChecksList({ checks }: { checks: DocumentChecksView | null }) {
  if (!checks || (checks.errors.length === 0 && checks.warnings.length === 0)) return null;
  return (
    <ul aria-label="Document checks" className="mb-3 space-y-1 rounded-sm border border-line-soft px-3 py-2 text-[13px]">
      {checks.errors.map((message, i) => (
        <li key={`e-${i}`} className="flex items-start gap-1.5 text-destructive">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>{message}</span>
        </li>
      ))}
      {checks.warnings.map((message, i) => (
        <li key={`w-${i}`} className="flex items-start gap-1.5 text-warning">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>{message}</span>
        </li>
      ))}
    </ul>
  );
}

function FitList({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <div>
      <h4 className="mb-1.5 text-[12.5px] font-semibold text-muted-foreground">{title}</h4>
      {items.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">{empty}</p>
      ) : (
        <ul className="list-disc space-y-1 pl-4 text-[13.5px] text-text-2">
          {items.map((item, i) => (
            <li key={`${item}-${i}`}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FitTags({ title, items, tone, empty }: { title: string; items: string[]; tone: "ok" | "gap"; empty: string }) {
  return (
    <div>
      <h4 className="mb-1.5 text-[12.5px] font-semibold text-muted-foreground">{title}</h4>
      {items.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">{empty}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {items.map((item, i) => (
            <span
              key={`${item}-${i}`}
              className={
                tone === "ok"
                  ? "inline-flex h-6 items-center rounded-sm border border-success/30 bg-success-soft px-[9px] text-[12.5px] text-success"
                  : "inline-flex h-6 items-center rounded-sm border border-warning/30 bg-warning-soft px-[9px] text-[12.5px] text-warning"
              }
            >
              {item}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
