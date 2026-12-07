"use client";

import { AppShell } from "@/components/layout";
import { appNavGroups } from "@/features/layout";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import Link from "next/link";

import type { Viewer } from "./viewer";

/** Product mark shown in the sidebar. */
function Brand() {
  return (
    <Link
      href="/"
      className="flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded bg-gradient-to-br from-indigo-500 to-indigo-700 text-white font-bold text-[13px] leading-none tracking-[-0.02em] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]">
        L
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold leading-tight text-foreground">LGA</span>
        <span className="block truncate text-xs text-muted-foreground">Job search workspace</span>
      </span>
    </Link>
  );
}

/**
 * The signed-in application shell with the shared navigation tree. Rendered
 * once by `src/app/(app)/layout.tsx`, so it persists across navigation; the
 * breadcrumb label comes from the current path.
 */
export function AppLayout({
  children,
  className,
  viewer = null,
}: {
  children: React.ReactNode;
  className?: string;
  /** The signed-in person, for the account menu (null when unknown). */
  viewer?: Viewer | null;
}) {
  return (
    <AppShell
      groups={appNavGroups}
      viewer={viewer}
      brand={<Brand />}
      actions={<ThemeToggle />}
      className={className}
    >
      {children}
    </AppShell>
  );
}