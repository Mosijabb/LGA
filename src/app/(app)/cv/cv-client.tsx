"use client";

import { useState } from "react";
import Link from "next/link";
import { Header } from "@/components/layout/header";
import { Section } from "@/components/layout/section";
import { Card, CardBody, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/lib/feedback/toast";
import { Label } from "@/components/ui/label";
import { FileText, Pencil, Save, X } from "lucide-react";
import { CvImportPanel } from "@/features/cv-management/import/cv-import-panel";
import type { CvImportDto } from "@/features/cv-management/import/serialize";
import { formatDate } from "@/lib/utils";
import { MasterCvSummary, readMasterCvContent } from "./master-cv-summary";

/** A legacy (pre-import) upload row, as passed from the server page. */
interface LegacyUploadDto {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  status: string;
}

/** The Master CV fields this view reads. */
interface MasterCvView {
  id: string;
  updatedAt: string | Date;
  careerObjective?: string | null;
  contentJson?: unknown;
  completeness?: number | null;
}

interface CvClientProps {
  initialUploads: LegacyUploadDto[];
  initialMasterCv: MasterCvView | null;
  initialImports: CvImportDto[];
  maxUploadBytes: number;
}

export function CvClient({ initialUploads, initialMasterCv, initialImports, maxUploadBytes }: CvClientProps) {
  // Legacy (pre-import) uploads; read-only here. New uploads go through CvImportPanel.
  const [uploads] = useState(initialUploads);
  const [masterCv, setMasterCv] = useState(initialMasterCv);
  // A router refresh (after "Build Master CV") passes a new Master CV: adopt it.
  const [previousInitial, setPreviousInitial] = useState(initialMasterCv);
  if (previousInitial !== initialMasterCv) {
    setPreviousInitial(initialMasterCv);
    setMasterCv(initialMasterCv);
  }
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [careerObjective, setCareerObjective] = useState(masterCv?.careerObjective ?? "");

  async function handleLinkToMaster(uploadId: string) {
    try {
      const res = await fetch("/api/cv", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uploadId }),
      });
      if (res.ok) {
        const data = await res.json();
        setMasterCv(data.data.masterCv);
        setEditing(false);
        toast.success("Master CV updated");
      } else {
        toast.error("Failed to link CV");
      }
    } catch {
      toast.error("Failed to link CV");
    }
  }

  /** Save the career objective through the Master CV API (records a revision). */
  async function handleSaveProfile() {
    setSaving(true);
    try {
      const objective = careerObjective.trim();
      const res = await fetch("/api/cv/master", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ careerObjective: objective.length > 0 ? objective : null, note: "Career objective edited" }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message ?? "Failed to save the career objective.");
      const saved = body?.data?.masterCv as { careerObjective?: string | null; updatedAt?: string } | null | undefined;
      setMasterCv((prev) =>
        prev
          ? {
              ...prev,
              careerObjective: saved?.careerObjective ?? (objective.length > 0 ? objective : null),
              updatedAt: saved?.updatedAt ?? prev.updatedAt,
            }
          : prev
      );
      setEditing(false);
      toast.success("Career objective saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save the career objective.");
    } finally {
      setSaving(false);
    }
  }

  const view = masterCv ? readMasterCvContent(masterCv.contentJson, masterCv.careerObjective) : null;
  const completeness = typeof masterCv?.completeness === "number" ? masterCv.completeness : null;

  return (
    <div className="space-y-3">
      <Header
        title="CV & Profile"
        description="Your Master CV is the profile every job is scored against. Import a CV to build or refresh it."
        className="mb-2"
      />

      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <Card className="min-w-0">
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <CardTitle>Master CV</CardTitle>
              <CardDescription>The canonical profile used for matching and tailored documents.</CardDescription>
            </div>
            {masterCv && !editing ? (
              <Button variant="default" size="sm" onClick={() => setEditing(true)}>
                <Pencil aria-hidden className="size-3.5" />
                Edit objective
              </Button>
            ) : null}
          </CardHeader>
          <CardBody className="space-y-5">
            {masterCv && view ? (
              <>
                <dl className="grid grid-cols-2 gap-3 rounded-md bg-sunken px-3.5 py-3 text-[13px]">
                  <div>
                    <dt className="text-muted-foreground">Last updated</dt>
                    <dd className="font-medium text-foreground" suppressHydrationWarning>{formatDate(masterCv.updatedAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Completeness</dt>
                    <dd className="flex items-center gap-2 font-medium text-foreground">
                      {completeness !== null ? (
                        <>
                          <span className="tabular-nums">{completeness}%</span>
                          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-border" aria-hidden>
                            <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, completeness))}%` }} />
                          </span>
                        </>
                      ) : (
                        "–"
                      )}
                    </dd>
                  </div>
                </dl>

                {editing ? (
                  <div className="space-y-2">
                    <Label htmlFor="career-objective">Career objective</Label>
                    <Textarea
                      id="career-objective"
                      value={careerObjective}
                      onChange={(e) => setCareerObjective(e.target.value)}
                      rows={4}
                      maxLength={4000}
                      placeholder="e.g. Polymer chemist moving bio-based wood adhesives from lab to production."
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="default"
                        onClick={() => {
                          setCareerObjective(masterCv.careerObjective ?? "");
                          setEditing(false);
                        }}
                      >
                        <X aria-hidden className="size-4" />
                        Cancel
                      </Button>
                      <Button variant="primary" onClick={handleSaveProfile} loading={saving} loadingText="Saving…">
                        <Save aria-hidden className="size-4" />
                        Save
                      </Button>
                    </div>
                  </div>
                ) : view.objective ? (
                  <p className="text-[13.5px] leading-relaxed text-text-2">{view.objective}</p>
                ) : null}

                <MasterCvSummary view={view} />

                <p className="border-t border-line-soft pt-3 text-[12.5px] text-muted-foreground">
                  Salary, locations and exclusions live in{" "}
                  <Link href="/settings/preferences" className="font-medium text-primary hover:underline">
                    Job preferences
                  </Link>
                  .
                </p>
              </>
            ) : (
              <div className="flex flex-col items-center gap-3 py-8 text-center">
                <span className="flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
                  <FileText aria-hidden className="size-5" />
                </span>
                <div className="space-y-1">
                  <p className="font-medium text-foreground">No Master CV yet</p>
                  <p className="max-w-xs text-[13px] text-muted-foreground">
                    Import your CV, then choose Build Master CV. Jobs are scored against it.
                  </p>
                </div>
              </div>
            )}
          </CardBody>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <div className="space-y-0.5">
              <CardTitle>Import CV</CardTitle>
              <CardDescription>
                Upload a PDF or DOCX. The text is extracted for review; your Master CV changes only when you build it from an import.
              </CardDescription>
            </div>
          </CardHeader>
          <CardBody>
            <CvImportPanel initialImports={initialImports} maxUploadBytes={maxUploadBytes} />
          </CardBody>
        </Card>
      </div>

      {uploads.length > 0 ? (
      <Section card flush title="Uploaded documents" description="Earlier CV files uploaded before the import pipeline.">
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[36rem] border-collapse">
            <thead>
              <tr className="text-left">
                <th scope="col" className="h-9 border-b border-border bg-muted/40 px-3.5 text-[12.5px] font-[550] text-muted-foreground">Filename</th>
                <th scope="col" className="h-9 border-b border-border bg-muted/40 px-3.5 text-[12.5px] font-[550] text-muted-foreground">Type</th>
                <th scope="col" className="h-9 border-b border-border bg-muted/40 px-3.5 text-right text-[12.5px] font-[550] text-muted-foreground">Size</th>
                <th scope="col" className="h-9 border-b border-border bg-muted/40 px-3.5 text-right text-[12.5px] font-[550] text-muted-foreground">Status</th>
                <th scope="col" className="h-9 border-b border-border bg-muted/40 px-3.5 text-right text-[12.5px] font-[550] text-muted-foreground">Action</th>
              </tr>
            </thead>
            <tbody>
              {uploads.map((u) => (
                <tr key={u.id} className="[&:last-child>td]:border-b-0">
                  <td className="h-[52px] border-b border-line-soft px-3.5">
                    <span className="flex items-center gap-2.5 font-[580] text-foreground">
                      <FileText aria-hidden className="size-4 flex-none text-muted-foreground" />
                      {u.filename}
                    </span>
                  </td>
                  <td className="h-[52px] border-b border-line-soft px-3.5 text-[13px] text-muted-foreground">{u.mimeType}</td>
                  <td className="h-[52px] border-b border-line-soft px-3.5 text-right text-[13px] tabular-nums text-muted-foreground">
                    {(u.sizeBytes / 1024).toFixed(1)} KB
                  </td>
                  <td className="h-[52px] border-b border-line-soft px-3.5 text-right">
                    <Badge variant="neutral">{u.status}</Badge>
                  </td>
                  <td className="h-[52px] border-b border-line-soft px-3.5 text-right">
                    {!masterCv && (
                      <Button size="sm" variant="default" onClick={() => handleLinkToMaster(u.id)}>
                        Link to Master CV
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
              {uploads.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                    No documents uploaded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>
      ) : null}
    </div>
  );
}
