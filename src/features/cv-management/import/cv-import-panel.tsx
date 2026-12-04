"use client";

// ---------------------------------------------------------------------------
// CvImportPanel - minimal CV import UI (Milestone 2.2)
// ---------------------------------------------------------------------------
// Select a PDF/DOCX, watch upload progress, see extraction status, retry
// transient failures and inspect the extracted text. It never converts the text
// into a candidate profile and never touches the Master CV.
//
// Usage:
//   <CvImportPanel initialImports={imports} maxUploadBytes={10 * 1024 * 1024} />
import { useRef, useState } from "react";
import { Upload as UploadIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { toast } from "@/lib/feedback/toast";

import { fetchCvImportText, retryCvImportRequest, uploadCvWithProgress } from "./client-api";
import { CvImportRow } from "./cv-import-row";
import type { CvImportDto } from "./serialize";

export interface CvImportPanelProps {
  initialImports: CvImportDto[];
  maxUploadBytes: number;
}

const ACCEPT = ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function CvImportPanel({ initialImports, maxUploadBytes }: CvImportPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [imports, setImports] = useState(initialImports);
  const [progress, setProgress] = useState<number | null>(null);
  const [phase, setPhase] = useState<"idle" | "uploading" | "processing">("idle");
  const [error, setError] = useState<string | null>(null);
  const [openText, setOpenText] = useState<{ id: string; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const limitMb = Math.floor(maxUploadBytes / (1024 * 1024));
  const upsert = (record: CvImportDto) =>
    setImports((current) => [record, ...current.filter((item) => item.id !== record.id)]);

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);

    if (file.size > maxUploadBytes) {
      setError(`The file is too large. The limit is ${limitMb} MB.`);
      return;
    }

    setPhase("uploading");
    setProgress(0);
    const result = await uploadCvWithProgress(file, (percent) => {
      setProgress(percent);
      if (percent >= 100) setPhase("processing");
    });
    setPhase("idle");
    setProgress(null);

    if (!result?.success || !result.data) {
      setError(result?.error?.message ?? "The upload failed. Check your connection and try again.");
      return;
    }
    upsert(result.data.import);
    setOpenText(null);
    toast.success(result.data.deduplicated ? "This file was already imported." : "Document imported.");
  }

  async function handleRetry(id: string) {
    setBusyId(id);
    setError(null);
    const body = await retryCvImportRequest(id);
    if (body?.success && body.data) upsert(body.data.import);
    else setError(body?.error?.message ?? "The retry failed. Please try again.");
    setBusyId(null);
  }

  async function handleToggleText(id: string) {
    if (openText?.id === id) {
      setOpenText(null);
      return;
    }
    setBusyId(id);
    setError(null);
    const body = await fetchCvImportText(id);
    if (body?.success && body.data) setOpenText({ id, text: body.data.text });
    else setError(body?.error?.message ?? "The extracted text could not be loaded.");
    setBusyId(null);
  }

  const busy = phase !== "idle";

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center gap-3 rounded-md border border-border bg-surface p-6 text-center">
        <UploadIcon aria-hidden className="size-8 text-muted-foreground" />
        <p className="max-w-prose text-sm text-muted-foreground">
          Upload a PDF or DOCX CV (up to {limitMb} MB). The original is kept and its text is extracted for review. Your
          Master CV is not changed.
        </p>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          onChange={handleFile}
          disabled={busy}
          className="sr-only"
          aria-label="Select a PDF or DOCX CV"
        />
        <Button
          variant="outline"
          loading={busy}
          loadingText={phase === "uploading" ? "Uploading…" : "Extracting text…"}
          onClick={() => inputRef.current?.click()}
        >
          Select file
        </Button>
        {progress !== null ? (
          <div className="w-full max-w-sm space-y-1">
            <Progress value={progress} aria-label="Upload progress" />
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {phase === "processing" ? "Extracting text…" : `Uploading ${progress}%`}
            </p>
          </div>
        ) : null}
      </div>

      {error ? (
        <Alert variant="danger">
          <AlertTitle>Import problem</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <ul className="space-y-3" aria-label="Imported documents">
        {imports.length === 0 ? (
          <li className="rounded-md border border-border bg-surface p-4 text-center text-sm text-muted-foreground">
            No documents imported yet.
          </li>
        ) : null}
        {imports.map((item) => (
          <CvImportRow
            key={item.id}
            item={item}
            busy={busyId === item.id}
            textOpen={openText?.id === item.id ? openText.text : null}
            onRetry={() => handleRetry(item.id)}
            onToggleText={() => handleToggleText(item.id)}
          />
        ))}
      </ul>
    </div>
  );
}
