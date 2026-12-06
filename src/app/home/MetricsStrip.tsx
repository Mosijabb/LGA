"use client";

import { TrendingUp, FileText, Clock, Send, MessageSquare, ExternalLink } from "lucide-react";

interface MetricsStripProps {
  newMatches: number;
  cvsTailored: number;
  awaitingApproval: number;
  applied: number;
  interviews: number;
  responses: number;
}

export function MetricsStrip({
  newMatches,
  cvsTailored,
  awaitingApproval,
  applied,
  interviews,
  responses,
}: MetricsStripProps) {
  const metrics = [
    { label: "New matches", value: newMatches, icon: TrendingUp, color: "text-primary" },
    { label: "CVs tailored", value: cvsTailored, icon: FileText, color: "text-info" },
    { label: "Awaiting approval", value: awaitingApproval, icon: Clock, color: "text-warning" },
    { label: "Applied", value: applied, icon: Send, color: "text-success" },
    { label: "Interviews", value: interviews, icon: MessageSquare, color: "text-info" },
    { label: "Responses", value: responses, icon: ExternalLink, color: "text-success" },
  ];

  return (
    <section className="rounded-lg border border-border bg-surface p-4">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {metrics.map((m) => (
          <div key={m.label} className="flex items-center gap-3 p-3 rounded-md bg-surface-secondary">
            <m.icon className={`size-5 ${m.color}`} aria-hidden />
            <div>
              <p className="text-body-small text-muted-foreground">{m.label}</p>
              <p className="text-page-title tabular-nums font-semibold text-foreground">{m.value}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}