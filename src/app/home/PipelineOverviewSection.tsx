"use client";

import Link from "next/link";
import { FileText, Send, Clock, MessageSquare, TrendingUp, AlertTriangle } from "lucide-react";
import { statusLabel } from "@/app/applications/status";

interface PipelineOverviewSectionProps {
  countByStatus: Map<string, number>;
  activeApplications: number;
}

export function PipelineOverviewSection({ countByStatus, activeApplications }: PipelineOverviewSectionProps) {
  const stages = [
    { id: "NEW", label: "New", icon: FileText },
    { id: "READY_TO_APPLY", label: "Ready to apply", icon: Send },
    { id: "APPLIED", label: "Applied", icon: Clock },
    { id: "SCREENING", label: "Screening", icon: MessageSquare },
    { id: "INTERVIEWING", label: "Interviewing", icon: MessageSquare },
    { id: "OFFER", label: "Offer", icon: TrendingUp },
    { id: "REJECTED", label: "Rejected", icon: AlertTriangle },
    { id: "WITHDRAWN", label: "Withdrawn", icon: AlertTriangle },
    { id: "ARCHIVED", label: "Archived", icon: Clock },
  ];

  const maxCount = Math.max(...stages.map((s) => countByStatus.get(s.id) ?? 0), 1);

  return (
    <section className="rounded-lg border border-border bg-surface p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-section-heading text-foreground">Pipeline overview</h2>
        <span className="text-body-small text-muted-foreground">{activeApplications} active</span>
      </div>
      <div className="space-y-2">
        {stages.map((stage) => {
          const count = countByStatus.get(stage.id) ?? 0;
          if (count === 0 && !["NEW", "READY_TO_APPLY", "APPLIED", "SCREENING", "INTERVIEWING", "OFFER"].includes(stage.id)) {
            return null;
          }
          const Icon = stage.icon;
          return (
            <Link
              key={stage.id}
              href={`/applications?stage=${stage.id}`}
              className="flex items-center gap-3 p-2 rounded-md hover:bg-surface-secondary transition-colors"
            >
              <Icon className="size-4.5 text-muted-foreground shrink-0" aria-hidden />
              <span className="text-body font-medium text-foreground truncate flex-1">{statusLabel(stage.id)}</span>
              <div className="flex items-center gap-2 shrink-0">
                <div className="h-1.5 w-24 bg-surface-secondary rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary"
                    style={{ width: `${(count / maxCount) * 100}%` }}
                    aria-hidden
                  />
                </div>
                <span className="text-body tabular-nums font-semibold text-foreground w-10 text-right">{count}</span>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}