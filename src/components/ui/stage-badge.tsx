"use client";

import { cn } from "@/lib/utils";

export type ApplicationStage =
  | "NEW"
  | "READY_TO_APPLY"
  | "APPLIED"
  | "SCREENING"
  | "INTERVIEWING"
  | "OFFER"
  | "REJECTED"
  | "WITHDRAWN"
  | "ARCHIVED";

const STAGE_CONFIG: Record<ApplicationStage, { label: string; color: string; icon?: React.ReactNode }> = {
  NEW: { label: "New", color: "bg-primary/15 text-primary border-primary/25" },
  READY_TO_APPLY: { label: "Ready to apply", color: "bg-success/15 text-success border-success/25" },
  APPLIED: { label: "Applied", color: "bg-info/15 text-info border-info/25" },
  SCREENING: { label: "Screening", color: "bg-warning/15 text-warning border-warning/25" },
  INTERVIEWING: { label: "Interviewing", color: "bg-info/15 text-info border-info/25" },
  OFFER: { label: "Offer", color: "bg-success/15 text-success border-success/25" },
  REJECTED: { label: "Rejected", color: "bg-danger/15 text-danger border-danger/25" },
  WITHDRAWN: { label: "Withdrawn", color: "bg-muted-foreground/15 text-muted-foreground border-muted-foreground/25" },
  ARCHIVED: { label: "Archived", color: "bg-surface-secondary text-muted-foreground border-border" },
};

interface StageBadgeProps {
  stage: ApplicationStage;
  count?: number;
  size?: "sm" | "md" | "lg";
  showCount?: boolean;
  className?: string;
}

export function StageBadge({ stage, count, size = "md", showCount = true, className }: StageBadgeProps) {
  const config = STAGE_CONFIG[stage] || STAGE_CONFIG.NEW;

  const sizeClasses = {
    sm: "px-2 py-0.5 text-[11px] gap-1",
    md: "px-2.5 py-1 text-xs gap-1.5",
    lg: "px-3 py-1.5 text-sm gap-2",
  };

  return (
    <span className={cn(
      "inline-flex items-center gap-1.5 rounded-md font-medium border",
      config.color,
      sizeClasses[size],
      className
    )}>
      {config.label}
      {showCount && count !== undefined && (
        <span className={cn(
          "inline-flex items-center justify-center min-w-[1.25rem] h-4 rounded-full text-[10px] font-medium",
          config.color.includes("bg-primary") ? "bg-primary text-primary-foreground" :
          config.color.includes("bg-success") ? "bg-success text-success-foreground" :
          config.color.includes("bg-warning") ? "bg-warning text-warning-foreground" :
          config.color.includes("bg-danger") ? "bg-danger text-danger-foreground" :
          config.color.includes("bg-info") ? "bg-info text-info-foreground" :
          "bg-muted-foreground text-muted-foreground"
        )}>
          {count > 99 ? "99+" : count}
        </span>
      )}
    </span>
  );
}

interface StagePillProps {
  stage: ApplicationStage;
  className?: string;
}

export function StagePill({ stage, className }: StagePillProps) {
  const config = STAGE_CONFIG[stage] || STAGE_CONFIG.NEW;

  return (
    <span className={cn(
      "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border",
      config.color,
      className
    )}>
      {config.label}
    </span>
  );
}