"use client";

import { headers } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { AppLayout } from "@/components/layout";
import { Header } from "@/components/layout/header";
import { Section } from "@/components/layout/section";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useState } from "react";
import { toast } from "@/lib/feedback/toast";
import { Label } from "@/components/ui/label";
import { Upload, FileText, Save } from "lucide-react";

export const metadata = { title: "CV & Profile" };

async function getCvData() {
  const ctx = await getWorkspaceContext(headers as unknown as Request);
  const workspaceId = ctx.workspaceId;

  const [uploads, masterCv] = await Promise.all([
    prisma.upload.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.masterCv.findUnique({
      where: { workspaceId },
    }),
  ]);

  return { uploads, masterCv };
}

export default async function CvRoute() {
  const data = await getCvData();
  return (
    <AppLayout>
      <CvClient initialUploads={data.uploads} initialMasterCv={data.masterCv} />
    </AppLayout>
  );
}

function CvClient({ initialUploads, initialMasterCv }: { initialUploads: any[]; initialMasterCv: any }) {
  const [uploads, setUploads] = useState(initialUploads);
  const [masterCv, setMasterCv] = useState(initialMasterCv);
  const [editing, setEditing] = useState(false);
  const [careerObjective, setCareerObjective] = useState(masterCv?.careerObjective ?? "");
  const [preferences, setPreferences] = useState("");

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/cv", {
        method: "POST",
        body: formData,
      });
      if (res.ok) {
        const data = await res.json();
        setUploads([data.data.upload, ...uploads]);
        toast.success("CV uploaded successfully");
      } else {
        toast.error("Failed to upload CV");
      }
    } catch {
      toast.error("Failed to upload CV");
    }
  }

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

  return (
    <div className="space-y-6">
      <Header title="CV & Profile" description="Manage your master CV and application documents." />

      <Section title="Upload CV" description="Upload your CV (PDF, DOCX, TXT, MD).">
        <div className="rounded-md border border-border bg-surface p-6 flex flex-col items-center gap-4">
          <Upload className="size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            Drag and drop your CV here, or click to select a file
          </p>
          <input type="file" accept=".pdf,.docx,.txt,.md" onChange={handleUpload} className="sr-only" />
          <Button
            onClick={() => document.querySelector("input[type='file']")?.click()}
            variant="outline"
          >
            Select file
          </Button>
        </div>
      </Section>

      <Section title="Master CV" description="Your canonical profile used for matching.">
        {masterCv ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-foreground">Last updated</p>
                <p className="text-sm text-muted-foreground">
                  {new Date(masterCv.updatedAt).toLocaleDateString()}
                </p>
              </div>
              <Button onClick={() => setEditing(true)}>Edit</Button>
            </div>
            <div className="rounded-md border border-border bg-surface p-4">
              {masterCv.contentJson && typeof masterCv.contentJson === "object" && "extractedText" in masterCv.contentJson && masterCv.contentJson.extractedText ? (
                <div className="text-sm text-muted-foreground max-h-64 overflow-y-auto">
                  {String(masterCv.contentJson.extractedText).slice(0, 500)}
                  {String(masterCv.contentJson.extractedText).length > 500 ? "…" : null}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No content extracted yet.</p>
              )}
            </div>
          </div>
        ) : (
          <div className="text-center py-8">
            <FileText className="size-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-sm text-muted-foreground">No master CV yet. Upload a CV to get started.</p>
          </div>
        )}
      </Section>

      {editing && masterCv && (
        <Card>
          <CardHeader>
            <CardTitle>Edit Master CV</CardTitle>
          </CardHeader>
          <CardBody className="space-y-4">
            <div className="space-y-2">
              <Label>Career Objective</Label>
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
            <div className="flex gap-2">
              <Button onClick={() => setEditing(false)} variant="outline">Cancel</Button>
              <Button onClick={handleSaveProfile}><Save className="size-4 mr-2" /> Save</Button>
            </div>
          </CardBody>
        </Card>
      )}

      <Section title="Uploaded Documents" description="Previously uploaded CV files.">
        <div className="rounded-md border border-border bg-surface overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-secondary text-left text-xs text-muted-foreground">
                <th className="px-4 py-3 font-medium">Filename</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium text-right">Size</th>
                <th className="px-4 py-3 font-medium text-right">Status</th>
                <th className="px-4 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {uploads.map((u) => (
                <tr key={u.id} className="border-b border-border">
                  <td className="px-4 py-3 font-medium">{u.filename}</td>
                  <td className="px-4 py-3">{u.mimeType}</td>
                  <td className="px-4 py-3 text-right">
                    {(u.sizeBytes / 1024).toFixed(1)} KB
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Badge variant="neutral" className="text-xs">{u.status}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {!masterCv && (
                      <Button size="sm" onClick={() => handleLinkToMaster(u.id)}>
                        Link to Master CV
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
              {uploads.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground text-sm">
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