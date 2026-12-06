"use client";

import { cn } from "@/lib/utils";

interface ScoreBadgeProps {
  score: number | null;
  maxScore?: number;
  showBar?: boolean;
  className?: string;
  size?: "sm" | "md" | "lg";
}

const SCORE_BANDS = [
  { min: 90, max: 100, label: "Excellent", color: "bg-success", textColor: "text-success-foreground" },
  { min: 75, max: 89, label: "Strong", color: "bg-primary", textColor: "text-primary-foreground" },
  { min: 50, max: 74, label: "Moderate", color: "bg-warning", textColor: "text-warning-foreground" },
  { min: 0, max: 49, label: "Weak", color: "bg-danger", textColor: "text-danger-foreground" },
] as const;

function getBand(score: number) {
  return SCORE_BANDS.find((b) => score >= b.min && score <= b.max) ?? SCORE_BANDS[3];
}

export function ScoreBadge({ score, maxScore = 100, showBar = true, className, size = "md" }: ScoreBadgeProps) {
  if (score === null || score === undefined) {
    return (
      <span className={cn("inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium bg-surface-secondary text-muted-foreground", className)}>
        <span className="font-mono tabular-nums">—</span>
        <span>/ {maxScore}</span>
      </span>
    );
  }

  const band = getBand(score);
  const percentage = Math.round((score / maxScore) * 100);

  const sizeClasses = {
    sm: "px-2 py-0.5 text-[11px] gap-1",
    md: "px-2.5 py-1 text-xs gap-1.5",
    lg: "px-3 py-1.5 text-sm gap-2",
  };

  return (
    <div className={cn("inline-flex flex-col items-start", className)}>
      <div className={cn(
        "inline-flex items-center gap-1.5 rounded-md font-medium",
        band.color,
        band.textColor,
        sizeClasses[size]
      )}>
        <span className="font-mono tabular-nums">{score}</span>
        <span className="opacity-70">/ {maxScore}</span>
      </div>
      {showBar && (
        <div className="mt-1 w-full h-1.5 bg-surface-secondary rounded-full overflow-hidden" style={{ minWidth: size === "sm" ? "60px" : size === "md" ? "80px" : "100px" }}>
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${percentage}%`, backgroundColor: `var(--${band.color.replace("bg-", "")})` }}
          />
        </div>
      )}
    </div>
  );
}

export function ScoreBadgeInline({ score, maxScore = 100, className }: { score: number | null; maxScore?: number; className?: string }) {
  if (score === null || score === undefined) {
    return (
      <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-surface-secondary text-muted-foreground", className)}>
        <span className="font-mono tabular-nums">—</span>
        <span className="opacity-50">/ {maxScore}</span>
      </span>
    );
  }

  const band = getBand(score);
  const percentage = Math.round((score / maxScore) * 100);

  return (
    <div className={cn("inline-flex items-center gap-1.5", className)}>
      <span className={cn(
        "inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium font-mono tabular-nums",
        band.color,
        band.textColor
      )}>
        {score} / {maxScore}
      </span>
      <div className="relative w-20 h-1.5 bg-surface-secondary rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${percentage}%`, backgroundColor: `var(--${band.color.replace("bg-", "")})` }}
        />
      </div>
    </div>
  );
}