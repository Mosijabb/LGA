"use client";

import { AppShell } from "@/components/layout";
import { appNavGroups } from "@/features/layout";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { Briefcase, Command, Bell, Pause, Play, AlertTriangle } from "lucide-react";
import Link from "next/link";

/** Product mark shown in the sidebar and, compactly, in the mobile header. */
function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/"
      className="flex min-w-0 items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-subtle">
        <Briefcase aria-hidden className="size-4" />
      </span>
      {compact ? null : (
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold leading-tight text-foreground">LGA</span>
          <span className="block truncate text-xs text-muted-foreground">Job Agent</span>
        </span>
      )}
    </Link>
  );
}

/** Automation status chip in the top bar. */
function AutomationStatusChip() {
  // TODO: Replace with real data from /api/automation/status
  const status = "active"; // "active" | "paused" | "needs-attention"
  const currentStep = "Matching jobs...";
  const lastRun = "Completed 2h ago • 12 new matches";

  const statusConfig = {
    active: { label: "Active", icon: Play, className: "bg-success/15 text-success border-success/25" },
    paused: { label: "Paused", icon: Pause, className: "bg-warning/15 text-warning border-warning/25" },
    "needs-attention": { label: "Needs attention", icon: AlertTriangle, className: "bg-danger/15 text-danger border-danger/25" },
  };

  const cfg = statusConfig[status];

  return (
    <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-md border text-xs font-medium">
      <cfg.icon className="size-3" aria-hidden />
      <span className={cfg.className}>{cfg.label}</span>
      {status === "active" && currentStep && (
        <>
          <span aria-hidden className="text-muted-foreground">·</span>
          <span className="text-muted-foreground truncate max-w-[160px]">{currentStep}</span>
        </>
      )}
      {lastRun && (
        <>
          <span aria-hidden className="text-muted-foreground">·</span>
          <span className="text-muted-foreground truncate max-w-[200px]">{lastRun}</span>
        </>
      )}
    </div>
  );
}

/** Command palette trigger (Cmd+K). */
function CommandPaletteTrigger() {
  return (
    <button
      type="button"
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border bg-surface-secondary text-xs text-muted-foreground hover:bg-surface-elevated hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
      aria-label="Open command palette (⌘K)"
    >
      <Command className="size-3.5" aria-hidden />
      <kbd className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono bg-surface border border-border">⌘K</kbd>
      <span className="hidden sm:inline">Command palette</span>
    </button>
  );
}

/** Attention/notification indicator. */
function AttentionIndicator() {
  // TODO: Replace with real count from /api/attention
  const count: number = 3;
  if (count === 0) return null;

  return (
    <button
      type="button"
      className="relative flex items-center justify-center size-9 rounded-md bg-danger/10 text-danger hover:bg-danger/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
      aria-label={`Notifications: ${count} items need attention`}
    >
      <Bell className="size-4" aria-hidden />
      <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-[10px] font-medium text-danger-foreground">
        {count > 9 ? "9+" : count}
      </span>
    </button>
  );
}

export function AppLayout({
  children,
  className,
  currentLabel,
}: {
  children: React.ReactNode;
  className?: string;
  /** Page name shown in the header breadcrumb (desktop). */
  currentLabel?: string;
}) {
  return (
    <AppShell
      groups={appNavGroups}
      brand={<Brand />}
      header={
        <div className="flex h-10 w-full items-center justify-between gap-3 px-4 border-b border-border bg-surface">
          <div className="flex items-center gap-3">
            <div className="lg:hidden">
              <Brand compact />
            </div>
            <div className="hidden min-w-0 items-center gap-2 text-sm text-muted-foreground lg:flex">
              <span className="font-medium text-foreground">LGA</span>
              <span aria-hidden>/</span>
              <span className="truncate font-medium text-foreground">{currentLabel}</span>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <AutomationStatusChip />
            <CommandPaletteTrigger />
            <AttentionIndicator />
            <ThemeToggle />
          </div>
        </div>
      }
      className={className}
    >
      {children}
    </AppShell>
  );
}