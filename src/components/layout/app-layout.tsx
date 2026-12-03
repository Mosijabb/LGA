"use client";

import { useSession } from "@/components/auth/session-provider";
import { AppShell } from "@/components/layout";
import { appNavGroups } from "@/features/layout";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { Button } from "@/components/ui/button";
import { LogOut } from "lucide-react";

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
      header={
        <div className="flex flex-1 items-center justify-between gap-3">
          <h1 className="truncate text-base font-semibold text-foreground">LGA</h1>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {context?.user && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  window.location.assign("/api/auth/logout");
                }}
                className="text-xs hidden sm:block"
              >
                <LogOut className="size-4 mr-1" /> Sign out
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