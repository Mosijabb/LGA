"use client";

// ---------------------------------------------------------------------------
// CvImportPanel
// ---------------------------------------------------------------------------
// Drag a PDF/DOCX onto the dropzone or pick it with the button, watch upload
// progress, see extraction status, retry transient failures and inspect the
// extracted text. It never converts the text into a candidate profile and never
// touches the Master CV.
//
// Usage:
//   <CvImportPanel initialImports={imports} maxUploadBytes={10 * 1024 * 1024} />
import { useRef, useState, type DragEvent, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { Upload as UploadIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { toast } from "@/lib/feedback/toast";
import { cn } from "@/lib/utils";

import { fetchCvImportText, retryCvImportRequest, uploadCvWithProgress } from "./client-api";
import { CvImportRow } from "./cv-import-row";
import type { CvImportDto } from "./serialize";

export interface CvImportPanelProps {
  initialImports: CvImportDto[];
  maxUploadBytes: number;
}

type Phase = "idle" | "uploading" | "processing";

const ACCEPT = ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function CvImportPanel({ initialImports, maxUploadBytes }: CvImportPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [imports, setImports] = useState(initialImports);
  const [progress, setProgress] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [openText, setOpenText] = useState<{ id: string; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const busy = phase !== "idle";
  const limitMb = Math.floor(maxUploadBytes / (1024 * 1024));
  const upsert = (record: CvImportDto) =>
    setImports((current) => [record, ...current.filter((item) => item.id !== record.id)]);

  async function importFile(file: File) {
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

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void importFile(file);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    if (busy) return;
    event.preventDefault();
    setDragging(true);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (busy) return;
    const file = event.dataTransfer.files?.[0];
    if (file) void importFile(file);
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

  async function handleBuildMaster(id: string) {
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch("/api/cv/master/from-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ importId: id }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message ?? "Failed to build Master CV.");
      toast.success("Master CV built from this import.");
      // Re-render the server page so the Master CV card shows the new profile.
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Failed to build Master CV.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div
        onDragOver={handleDragOver}
        onDragEnter={handleDragOver}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        data-dragging={dragging || undefined}
        className={cn(
          "flex flex-col items-center gap-4 rounded border border-dashed border-border bg-background px-6 py-10 text-center transition-colors duration-150",
          dragging && "border-primary bg-primary-soft",
          busy && "opacity-80"
        )}
      >
        <span className="flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
          <UploadIcon aria-hidden className="size-5" />
        </span>
        <div className="space-y-1">
          <p className="font-[580] text-foreground">
            {dragging ? "Drop your CV to import it" : "Drag and drop your CV here"}
          </p>
          <p className="text-xs text-muted-foreground">
            PDF or DOCX, up to {limitMb} MB. The original is kept and its text is extracted for review.
          </p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          onChange={handleInputChange}
          disabled={busy}
          className="sr-only"
          aria-label="Select a PDF or DOCX CV"
        />
        <Button
          variant="default"
          loading={busy}
          loadingText={phase === "uploading" ? "Uploading…" : "Extracting text…"}
          onClick={() => inputRef.current?.click()}
        >
          Select file
        </Button>
        {progress !== null ? (
          <div className="w-full max-w-sm space-y-1.5">
            <Progress value={progress} aria-label="Upload progress" />
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {phase === "processing" ? "Extracting text…" : `Uploading ${progress}%`}
            </p>
          </div>
        ) : null}
      </div>

      <p className="text-xs text-muted-foreground">
        Your Master CV is not changed by importing. Review the extracted text, then choose Build Master CV when you are ready.
      </p>

      {error ? (
        <Alert variant="danger">
          <AlertTitle>Import problem</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <ul className="space-y-3" aria-label="Imported documents">
        {imports.length === 0 ? (
          <li className="rounded border border-border bg-background p-6 text-center text-muted-foreground">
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
            onBuildMaster={item.status === "EXTRACTED" ? () => handleBuildMaster(item.id) : undefined}
          />
        ))}
      </ul>
    </div>
  );
}
