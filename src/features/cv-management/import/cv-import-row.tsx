"use client";

// One imported document: status badge, details, OCR/failure notices, retry and
// extracted-text inspection. Presentational: all actions come in as props.
import { FileText } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { formatFileSize } from "./client-api";
import type { CvImportDto } from "./serialize";

type BadgeVariant = "neutral" | "primary" | "success" | "warning" | "danger";

const STATUS_PRESENTATION: Record<string, { label: string; variant: BadgeVariant }> = {
  PENDING: { label: "Uploaded", variant: "neutral" },
  PROCESSING: { label: "Processing", variant: "primary" },
  EXTRACTED: { label: "Text extracted", variant: "success" },
  OCR_REQUIRED: { label: "OCR required", variant: "warning" },
  FAILED: { label: "Failed", variant: "danger" },
};

export interface CvImportRowProps {
  item: CvImportDto;
  busy: boolean;
  /** Extracted text when the viewer is open, otherwise null. */
  textOpen: string | null;
  onRetry: () => void;
  onToggleText: () => void;
  onBuildMaster?: () => void;
}

export function CvImportRow({ item, busy, textOpen, onRetry, onToggleText, onBuildMaster }: CvImportRowProps) {
  const status = STATUS_PRESENTATION[item.status] ?? { label: item.status, variant: "neutral" as const };
  const details = [
    formatFileSize(item.sizeBytes),
    item.pageCount !== null ? `${item.pageCount} page${item.pageCount === 1 ? "" : "s"}` : null,
    item.wordCount !== null ? `${item.wordCount} words` : null,
  ].filter(Boolean);

  return (
    <li className="space-y-3 rounded-[8px] border border-border bg-background p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] bg-card text-muted-foreground ring-1 ring-border">
            <FileText aria-hidden className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-[580] text-foreground" title={item.filename}>{item.filename}</p>
            <p className="text-[12.5px] text-muted-foreground">{details.join(" · ")}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={status.variant}>{status.label}</Badge>
          {item.status === "EXTRACTED" ? (
            <>
              <Button size="sm" variant="outline" loading={busy} onClick={onToggleText} aria-expanded={textOpen !== null}>
                {textOpen !== null ? "Hide text" : "View text"}
              </Button>
              {onBuildMaster && (
                <Button size="sm" loading={busy} onClick={onBuildMaster}>
                  Build Master CV
                </Button>
              )}
            </>
          ) : null}
          {item.retryable ? (
            <Button size="sm" variant="outline" loading={busy} onClick={onRetry}>
              Retry
            </Button>
          ) : null}
        </div>
      </div>

      {item.status === "OCR_REQUIRED" ? (
        <Alert variant="warning">
          <AlertTitle>Scanned document</AlertTitle>
          <AlertDescription>{item.errorMessage}</AlertDescription>
        </Alert>
      ) : null}
      {item.status === "FAILED" && item.errorMessage ? (
        <Alert variant="danger">
          <AlertTitle>Extraction failed</AlertTitle>
          <AlertDescription>{item.errorMessage}</AlertDescription>
        </Alert>
      ) : null}
      {item.warnings.length > 0 ? <p className="text-xs text-muted-foreground">{item.warnings.join(" ")}</p> : null}

      {textOpen !== null ? (
        <pre
          tabIndex={0}
          aria-label={`Extracted text of ${item.filename}`}
          className="max-h-96 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-surface-secondary p-4 font-sans text-sm leading-relaxed text-foreground"
        >
          {textOpen}
        </pre>
      ) : null}
    </li>
  );
}
