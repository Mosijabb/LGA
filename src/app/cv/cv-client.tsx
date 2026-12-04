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
    <div className="space-y-8">
      <Header
        title="CV & Profile"
        description="Import your CV once and keep your Master CV up to date for matching."
      />

      <div className="grid gap-6 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <Card className="h-full">
            <CardHeader>
              <CardTitle>Import CV</CardTitle>
              <CardDescription>
                Upload a PDF or DOCX to extract its text for review. This does not change your Master CV.
              </CardDescription>
            </CardHeader>
            <CardBody>
              <CvImportPanel initialImports={initialImports} maxUploadBytes={maxUploadBytes} />
            </CardBody>
          </Card>
        </div>

        <div className="xl:col-span-2">
          <Card className="h-full">
            <CardHeader className="flex-row items-start justify-between gap-3">
              <div className="space-y-1.5">
                <CardTitle>Master CV</CardTitle>
                <CardDescription>Your canonical profile used for matching.</CardDescription>
              </div>
              {masterCv && !editing ? (
                <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                  <Pencil aria-hidden className="size-3.5" />
                  Edit
                </Button>
              ) : null}
            </CardHeader>
            <CardBody className="space-y-4">
              {masterCv ? (
                <>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Last updated</span>
                    <span className="font-medium text-foreground">
                      {new Date(masterCv.updatedAt).toLocaleDateString()}
                    </span>
                  </div>
                  {extractedText ? (
                    <div className="max-h-64 overflow-y-auto rounded-md border border-border bg-surface-secondary p-4 text-sm leading-relaxed text-muted-foreground whitespace-pre-wrap">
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
            <CardTitle>Edit Master CV</CardTitle>
            <CardDescription>Update the career objective and preferences used for matching.</CardDescription>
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
              <Button variant="outline" onClick={() => setEditing(false)}>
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

      <Section title="Uploaded documents" description="Earlier CV files uploaded before the import pipeline.">
        <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-subtle">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-secondary text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                <th scope="col" className="px-4 py-3">Filename</th>
                <th scope="col" className="px-4 py-3">Type</th>
                <th scope="col" className="px-4 py-3 text-right">Size</th>
                <th scope="col" className="px-4 py-3 text-right">Status</th>
                <th scope="col" className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {uploads.map((u) => (
                <tr key={u.id} className="transition-colors hover:bg-surface-secondary/50">
                  <td className="px-4 py-3 font-medium text-foreground">{u.filename}</td>
                  <td className="px-4 py-3 text-muted-foreground">{u.mimeType}</td>
                  <td className="px-4 py-3 text-right text-muted-foreground">
                    {(u.sizeBytes / 1024).toFixed(1)} KB
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Badge variant="neutral">{u.status}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {!masterCv && (
                      <Button size="sm" variant="outline" onClick={() => handleLinkToMaster(u.id)}>
                        Link to Master CV
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
              {uploads.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-muted-foreground">
                    No documents uploaded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
