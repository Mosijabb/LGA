"use client";

import { AppShell } from "@/components/layout";
import { appNavGroups } from "@/features/layout";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { Briefcase } from "lucide-react";
import Link from "next/link";

/** Product mark shown in the sidebar and, compactly, in the mobile header. */
function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/dashboard"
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
        <div className="flex flex-1 items-center justify-between gap-3">
          <div className="lg:hidden">
            <Brand compact />
          </div>
          <div className="hidden min-w-0 items-center gap-2 text-sm text-muted-foreground lg:flex">
            <span>LGA</span>
            <span aria-hidden>/</span>
            <span className="truncate font-medium text-foreground">{currentLabel}</span>
          </div>
          <div className="ml-auto flex items-center gap-1">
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