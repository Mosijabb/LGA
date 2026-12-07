import Link from "next/link";
import { AlertTriangle, Pause, Play, RefreshCw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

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

const STATUS = {
  running: { label: "Running", icon: RefreshCw, variant: "primary", spin: true },
  active: { label: "Automation active", icon: Play, variant: "success", spin: false },
  paused: { label: "Automation paused", icon: Pause, variant: "warning", spin: false },
  "needs-attention": { label: "Needs attention", icon: AlertTriangle, variant: "danger", spin: false },
} as const;

function kindLabel(kind: string): string {
  return kind.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}

/** Compact automation status for the page header actions. */
export function AutomationStatusSection({ status, automationEnabled, currentStep, lastRun }: AutomationStatusSectionProps) {
  const cfg = STATUS[status];
  const Icon = cfg.icon;
  const lastRunTone = lastRun?.status === "SUCCEEDED" || lastRun?.status === "COMPLETED"
    ? "success"
    : lastRun?.status === "FAILED"
      ? "danger"
      : "neutral";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant={cfg.variant} className="h-[26px] px-2.5">
        <Icon className={cfg.spin ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden />
        {cfg.label}
      </Badge>
      {currentStep && status === "running" ? (
        <span className="text-[13px] text-muted-foreground">{currentStep}</span>
      ) : null}
      {lastRun ? (
        <span className="hidden items-center gap-1.5 text-[12.5px] text-muted-foreground md:inline-flex">
          Last run: {kindLabel(lastRun.kind)}
          <Badge variant={lastRunTone}>{kindLabel(lastRun.status)}</Badge>
        </span>
      ) : null}
      <Button variant="default" asChild>
        <Link href="/settings">
          {automationEnabled ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
          {automationEnabled ? "Pause automation" : "Enable automation"}
        </Link>
      </Button>
      <Button variant="default" asChild>
        <Link href="/discover">
          <RefreshCw className="size-4" aria-hidden /> Run now
        </Link>
      </Button>
    </div>
  );
}
