"use client";

// ---------------------------------------------------------------------------
// Application detail: fit explanation, history, documents and status
// ---------------------------------------------------------------------------
// Shows why a job scored as it did, every status change, and the latest version
// of the tailored CV and cover letter. Documents can be edited (saved as a new
// version) and downloaded. Nothing is submitted: applying is a manual step.
import { useState } from "react";
import { Section } from "@/components/layout/section";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
  }>;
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
      const saved = body.data.document as { id: string; kind: string; version: number; title: string; content: string; updatedAt: string };
      setDetail((prev) => ({
        ...prev,
        documents: prev.documents.map((d) =>
          d.kind === saved.kind
            ? { ...d, id: saved.id, version: saved.version, versionCount: saved.version, content: saved.content, updatedAt: saved.updatedAt }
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

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Section title="Documents" description="Latest version of each prepared document. Edits are saved as new versions.">
          {detail.documents.length === 0 ? (
            <p className="text-sm text-muted-foreground">No documents have been prepared for this application.</p>
          ) : (
            detail.documents.map((doc) => (
              <Card key={doc.id}>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    {KIND_LABEL[doc.kind] ?? doc.kind}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      (version {doc.version} of {doc.versionCount})
                    </span>
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    <Button asChild variant="outline" size="sm">
                      <a href={`/api/applications/${detail.id}/documents/${doc.id}/download`}>Download .md</a>
                    </Button>
                    {editing === doc.id ? null : (
                      <Button variant="outline" size="sm" onClick={() => startEdit(doc.id, doc.content)}>
                        Edit
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardBody>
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
                        <Button variant="outline" onClick={() => setEditing(null)} disabled={savingDoc}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <pre
                      tabIndex={0}
                      aria-label={`${KIND_LABEL[doc.kind] ?? doc.kind} preview`}
                      className="max-h-[32rem] overflow-auto whitespace-pre-wrap rounded-md border border-border bg-surface-secondary p-4 text-sm text-foreground"
                    >
                      {doc.content}
                    </pre>
                  )}
                </CardBody>
              </Card>
            ))
          )}
        </Section>

        <Section title="Status history" description="Every stage change, oldest first.">
          {detail.events.length === 0 ? (
            <p className="text-sm text-muted-foreground">No history yet.</p>
          ) : (
            <ol className="space-y-2">
              {detail.events.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface p-3 text-sm">
                  <span>
                    {e.fromStatus ? `${statusLabel(e.fromStatus)} → ` : ""}
                    <span className="font-medium">{statusLabel(e.toStatus)}</span>
                    {e.note ? <span className="text-muted-foreground"> — {e.note}</span> : null}
                  </span>
                  <time className="text-xs text-muted-foreground" dateTime={e.createdAt}>
                    {new Date(e.createdAt).toLocaleString()}
                  </time>
                </li>
              ))}
            </ol>
          )}
        </Section>
      </div>

      <div className="space-y-6">
        <Section title="Status">
          <div className="space-y-3">
            <Badge variant="primary">{statusLabel(status)}</Badge>
            <div className="space-y-2">
              <Label htmlFor="detail-status">Change status</Label>
              <Select value={status} onValueChange={updateStatus} disabled={savingStatus}>
                <SelectTrigger id="detail-status">
                  <SelectValue>{statusLabel(status)}</SelectValue>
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
          </div>
        </Section>

        <Section title="Fit assessment" description="How this job matches your Master CV.">
          {detail.assessment ? (
            <div className="space-y-4 text-sm">
              <p>
                <span className="text-2xl font-bold">{detail.assessment.score}</span>
                <span className="text-muted-foreground"> / 100 · {detail.assessment.band}</span>
              </p>
              <FitList title="Matching qualifications" items={detail.assessment.matched} empty="None identified." />
              <FitList title="Missing requirements" items={detail.assessment.missing} empty="None identified." />
              <FitList title="Concerns" items={detail.assessment.concerns} empty="None." />
              <FitList title="Reasons for the score" items={detail.assessment.reasons} empty="No explanation recorded." />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">This job has not been assessed yet.</p>
          )}
        </Section>

        <Section title="Job">
          <div className="space-y-2 text-sm">
            <p>{detail.job.location ?? "Location not specified"}</p>
            {detail.sourceUrl ? (
              <a
                href={detail.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline underline-offset-4 hover:no-underline"
              >
                Open the original posting
              </a>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Nothing is submitted by LGA. Apply on the employer&apos;s site after reviewing the documents.
            </p>
          </div>
        </Section>
      </div>
    </div>
  );
}

function FitList({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">{title}</h4>
      {items.length === 0 ? (
        <p className="text-muted-foreground">{empty}</p>
      ) : (
        <ul className="list-disc space-y-1 pl-5">
          {items.map((item, i) => (
            <li key={`${item}-${i}`}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
