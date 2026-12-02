"use client";

import { AppShell } from "@/components/layout";
import { appNavGroups } from "@/features/layout";
import { ThemeToggle } from "@/components/ui/theme-toggle";

/**
 * Wraps authenticated-area content in the responsive application shell.
 *
 * `AppShell` is a client component (it owns the mobile drawer state), so it is
 * rendered here rather than from a server page. Every page in the area should
 * render its content as `children` and let this own the frame.
 */
export function AppLayout({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <AppShell
      groups={appNavGroups}
      header={
        <div className="flex flex-1 items-center justify-between gap-3">
          <h1 className="truncate text-base font-semibold text-foreground">AppTemplate</h1>
          <ThemeToggle />
        </div>
      }
      className={className}
    >
      {children}
    </AppShell>
  );
}