"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";

interface DiffViewProps {
  original: string;
  modified: string;
  contextLines?: number;
  className?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function computeDiff(original: string, modified: string): {
  type: "equal" | "insert" | "delete" | "replace";
  originalLine?: string;
  modifiedLine?: string;
  lineNumber?: number;
}[] {
  const origLines = original.split("\n");
  const modLines = modified.split("\n");
  const result: {
    type: "equal" | "insert" | "delete" | "replace";
    originalLine?: string;
    modifiedLine?: string;
    lineNumber?: number;
  }[] = [];

  let i = 0, j = 0;
  while (i < origLines.length || j < modLines.length) {
    const origLine = origLines[i];
    const modLine = modLines[j];

    if (i < origLines.length && j < modLines.length && origLine === modLine) {
      result.push({ type: "equal", originalLine: origLine, modifiedLine: modLine, lineNumber: i + 1 });
      i++; j++;
    } else if (j < modLines.length && (i >= origLines.length || !origLines.slice(i).includes(modLine))) {
      result.push({ type: "insert", modifiedLine: modLine, lineNumber: j + 1 });
      j++;
    } else if (i < origLines.length && (j >= modLines.length || !modLines.slice(j).includes(origLine))) {
      result.push({ type: "delete", originalLine: origLine, lineNumber: i + 1 });
      i++;
    } else {
      result.push({ type: "replace", originalLine: origLine, modifiedLine: modLine, lineNumber: i + 1 });
      i++; j++;
    }
  }

  return result;
}

export function DiffView({ original, modified, contextLines = 3, className }: DiffViewProps) {
  const diffs = useMemo(() => computeDiff(original, modified), [original, modified]);

  return (
    <div className={cn("font-mono text-sm overflow-auto", className)}>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <div className="mb-2 text-xs font-medium text-muted-foreground">Original</div>
          <pre className="whitespace-pre-wrap rounded-md border border-border bg-surface-secondary p-3 max-h-[500px] overflow-auto">
            {diffs.map((d, idx) => (
              <div
                key={idx}
                className={cn(
                  "relative",
                  d.type === "delete" && "bg-danger/15 text-danger",
                  d.type === "replace" && "bg-danger/10 text-danger"
                )}
              >
                <span className="absolute left-0 top-0 bottom-0 w-8 text-right pr-2 text-[10px] text-muted-foreground select-none">
                  {d.lineNumber ?? ""}
                </span>
                <span className="ml-8">{escapeHtml(d.originalLine ?? "")}</span>
              </div>
            ))}
          </pre>
        </div>
        <div>
          <div className="mb-2 text-xs font-medium text-muted-foreground">Modified</div>
          <pre className="whitespace-pre-wrap rounded-md border border-border bg-surface-secondary p-3 max-h-[500px] overflow-auto">
            {diffs.map((d, idx) => (
              <div
                key={idx}
                className={cn(
                  "relative",
                  d.type === "insert" && "bg-success/15 text-success",
                  d.type === "replace" && "bg-success/10 text-success"
                )}
              >
                <span className="absolute left-0 top-0 bottom-0 w-8 text-right pr-2 text-[10px] text-muted-foreground select-none">
                  {d.lineNumber ?? ""}
                </span>
                <span className="ml-8">{escapeHtml(d.modifiedLine ?? "")}</span>
              </div>
            ))}
          </pre>
        </div>
      </div>
    </div>
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function InlineDiff({ original, modified, className }: { original: string; modified: string; className?: string }) {
  const origWords = original.split(/(\s+)/);
  const modWords = modified.split(/(\s+)/);
  // Simple word-level diff for inline display
  // This is a simplified version - in production you'd want a proper diff algorithm
  return (
    <span className={cn("inline-flex flex-wrap gap-1", className)}>
      {modWords.map((word, idx) => (
        <span key={idx} className={cn(
          "inline",
          origWords.includes(word) ? "" : "bg-success/20 text-success underline"
        )}>
          {word}
        </span>
      ))}
    </span>
  );
}