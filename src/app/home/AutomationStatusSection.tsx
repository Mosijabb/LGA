"use client";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { Play, Pause, AlertTriangle, RefreshCw } from "lucide-react";

interface AutomationStatusSectionProps {
  status: "running" | "active" | "paused" | "needs-attention";
  automationEnabled: boolean;
  currentStep: string | null;
  lastRun: {
    status: string;
    kind: string;
    startedAt: string;
    completedAt: string | null;
    error: string | null;
  } | null;
}

export function AutomationStatusSection({
  status,
  automationEnabled,
  currentStep,
  lastRun,
}: AutomationStatusSectionProps) {
  const statusConfig = {
    running: { label: "Running", icon: RefreshCw, className: "bg-info/15 text-info border-info/25", pulse: true },
    active: { label: "Active", icon: Play, className: "bg-success/15 text-success border-success/25", pulse: false },
    paused: { label: "Paused", icon: Pause, className: "bg-warning/15 text-warning border-warning/25", pulse: false },
    "needs-attention": { label: "Needs attention", icon: AlertTriangle, className: "bg-danger/15 text-danger border-danger/25", pulse: false },
  };

  const cfg = statusConfig[status];

  return (
    <section className="rounded-lg border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-md border text-sm font-medium ${cfg.className}`}>
            <cfg.icon className={`size-3.5 ${cfg.pulse ? "animate-spin" : ""}`} aria-hidden />
            <span>{cfg.label}</span>
          </div>
          {currentStep && status === "running" && (
            <span className="text-body text-muted-foreground">{currentStep}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {lastRun && (
            <span className="text-body-small text-muted-foreground hidden sm:inline">
              Last run: {lastRun.kind} ·{" "}
              <Badge variant={lastRun.status === "COMPLETED" ? "success" : lastRun.status === "FAILED" ? "danger" : "neutral"}>
                {lastRun.status}
              </Badge>
              {lastRun.completedAt && ` · ${new Date(lastRun.completedAt).toLocaleString()}`}
            </span>
          )}
          <Button variant={automationEnabled ? "secondary" : "primary"} size="sm" asChild>
            <Link href="/settings">
              {automationEnabled ? (
                <>
                  <Pause className="h-3.5 w-3.5 mr-1.5" /> Pause Automation
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 mr-1.5" /> Enable Automation
                </>
              )}
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/agent">
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Run Now
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}