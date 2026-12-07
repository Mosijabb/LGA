"use client";

import { useState } from "react";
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
  const [editing, setEditing] = useState(false);
  const [careerObjective, setCareerObjective] = useState(
    masterCv?.careerObjective ?? ""
  );
  const [preferences, setPreferences] = useState("");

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

  async function handleSaveProfile() {
    try {
      const res = await fetch("/api/cv", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uploadId: masterCv?.id ?? "",
          careerObjective,
          preferencesJson: preferences ? { raw: preferences } : {},
        }),
      });
      if (res.ok) {
        setEditing(false);
        toast.success("Profile saved");
      } else {
        toast.error("Failed to save profile");
      }
    } catch {
      toast.error("Failed to save profile");
    }
  }

  const extractedText =
    masterCv?.contentJson && typeof masterCv.contentJson === "object" && "extractedText" in masterCv.contentJson
      ? String(masterCv.contentJson.extractedText ?? "")
      : "";

  return (
    <div className="space-y-3">
      <Header
        title="CV & Profile"
        description="Import your CV once and keep your Master CV up to date for matching."
        className="mb-2"
      />

      <div className="grid gap-3 xl:grid-cols-5">
        <div className="min-w-0 xl:col-span-3">
          <Card className="h-full">
            <CardHeader>
              <div className="space-y-0.5">
                <CardTitle>Import CV</CardTitle>
                <CardDescription>
                  Upload a PDF or DOCX to extract its text for review. This does not change your Master CV.
                </CardDescription>
              </div>
            </CardHeader>
            <CardBody>
              <CvImportPanel initialImports={initialImports} maxUploadBytes={maxUploadBytes} />
            </CardBody>
          </Card>
        </div>

        <div className="min-w-0 xl:col-span-2">
          <Card className="h-full">
            <CardHeader className="flex-row items-start justify-between gap-3">
              <div className="space-y-0.5">
                <CardTitle>Master CV</CardTitle>
                <CardDescription>Your canonical profile used for matching.</CardDescription>
              </div>
              {masterCv && !editing ? (
                <Button variant="default" size="sm" onClick={() => setEditing(true)}>
                  <Pencil aria-hidden className="size-3.5" />
                  Edit
                </Button>
              ) : null}
            </CardHeader>
            <CardBody className="space-y-4">
              {masterCv ? (
                <>
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-muted-foreground">Last updated</span>
                    <span className="font-medium text-foreground">
                      {new Date(masterCv.updatedAt).toLocaleDateString()}
                    </span>
                  </div>
                  {extractedText ? (
                    <div className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-[8px] border border-border bg-background p-4 text-[13px] leading-relaxed text-text-2">
                      {extractedText.slice(0, 500)}
                      {extractedText.length > 500 ? "…" : null}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No content extracted yet.</p>
                  )}
                </>
              ) : (
                <div className="flex flex-col items-center gap-3 py-6 text-center">
                  <span className="flex size-12 items-center justify-center rounded-full bg-surface-secondary text-muted-foreground">
                    <FileText aria-hidden className="size-5" />
                  </span>
                  <p className="max-w-xs text-sm text-muted-foreground">
                    No Master CV yet. Import a CV and link it to get started.
                  </p>
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      {editing && masterCv ? (
        <Card>
          <CardHeader>
            <div className="space-y-0.5">
              <CardTitle>Edit Master CV</CardTitle>
              <CardDescription>Update the career objective and preferences used for matching.</CardDescription>
            </div>
          </CardHeader>
          <CardBody className="space-y-5">
            <div className="space-y-2">
              <Label>Career objective</Label>
              <Textarea
                value={careerObjective}
                onChange={(e) => setCareerObjective(e.target.value)}
                rows={3}
                placeholder="e.g. Software engineer with focus on AI/ML…"
              />
            </div>
            <div className="space-y-2">
              <Label>Preferences</Label>
              <Textarea
                value={preferences}
                onChange={(e) => setPreferences(e.target.value)}
                rows={3}
                placeholder="Locations, salary, remote preference…"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="default" onClick={() => setEditing(false)}>
                <X aria-hidden className="size-4" />
                Cancel
              </Button>
              <Button onClick={handleSaveProfile}>
                <Save aria-hidden className="size-4" />
                Save
              </Button>
            </div>
          </CardBody>
        </Card>
      ) : null}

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
