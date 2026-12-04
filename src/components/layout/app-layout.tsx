"use client";

import { useSession } from "@/components/auth/session-provider";
import { AppShell } from "@/components/layout";
import { appNavGroups } from "@/features/layout";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { Button } from "@/components/ui/button";
import { Briefcase, LogOut } from "lucide-react";
import Link from "next/link";

/** Product mark shown in the sidebar and, compactly, in the mobile header. */
function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/dashboard"
      className="flex min-w-0 items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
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
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const { context } = useSession();

  return (
    <AppShell
      groups={appNavGroups}
      brand={<Brand />}
      header={
        <div className="flex flex-1 items-center justify-between gap-3">
          <div className="lg:hidden">
            <Brand compact />
          </div>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            {context?.user && (
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="gap-1.5 text-muted-foreground hover:text-foreground"
              >
                {/* Sign-out is a GET to a route handler, not an App Router page, so a
                    plain link is the correct element. It needs no client-side handler. */}
                <a href="/api/auth/logout" aria-label="Sign out">
                  <LogOut className="size-4" aria-hidden />
                  <span className="hidden sm:inline">Sign out</span>
                </a>
              </Button>
            )}
          </div>
        </div>
      }
      className={className}
    >
      {children}
    </AppShell>
  );
}