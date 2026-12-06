"use client";

import { Menu, X, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Sidebar } from "@/components/layout/sidebar";
import { cn } from "@/lib/utils";
import type { AppShellProps } from "@/types/layout";

/**
 * The responsive application shell.
 *
 * Desktop: a fixed sidebar (240px, collapsible to 56px) beside a scrolling main
 * column that carries the header and page content. Mobile: the sidebar becomes
 * a slide-in drawer behind an overlay.
 *
 * The component owns drawer open/closed and sidebar collapsed state. Navigation
 * items come from `groups`; the active item is derived from `usePathname()`.
 */
export function AppShell({
  children,
  groups,
  header,
  brand,
  className,
}: AppShellProps) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const closeDrawer = () => setDrawerOpen(false);

  // Escape closes the mobile drawer.
  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  // Lock body scroll while the drawer is open.
  useEffect(() => {
    if (!drawerOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [drawerOpen]);

  const navContent = (
    <Sidebar groups={groups} currentPath={pathname} onNavigate={closeDrawer} collapsed={collapsed} />
  );

  return (
    <div className={cn("min-h-dvh bg-background", className)}>
      <div className={cn(
        "hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-sidebar lg:flex lg:flex-col transition-all duration-200",
        collapsed ? "w-14" : "w-60"
      )}>
        {brand ? (
          <div className={cn(
            "shrink-0 border-b border-border px-3 py-3 transition-all duration-200",
            collapsed && "px-2"
          )}>
            {brand}
          </div>
        ) : null}
        <div className="min-h-0 flex-1 overflow-y-auto">{navContent}</div>
        <div className="shrink-0 border-t border-border p-2">
          <Button
            variant="ghost"
            size="icon"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapsed(!collapsed)}
            className="w-full justify-center"
          >
            {collapsed ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
          </Button>
        </div>
      </div>

      <div className={cn(
        "flex min-w-0 flex-1 flex-col transition-all duration-200",
        collapsed ? "lg:pl-14" : "lg:pl-60"
      )}>
        <header className="sticky top-0 z-header flex h-10 items-center gap-3 border-b border-border bg-surface px-4 shadow-subtle sm:px-6">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Open navigation"
            className="lg:hidden"
            onClick={() => setDrawerOpen(true)}
          >
            <Menu className="size-5" />
          </Button>
          {header ?? <ShellHeader />}
        </header>

        <main className="flex-1 px-4 py-4 sm:px-6 lg:px-8">{children}</main>
      </div>

      {drawerOpen ? (
        <>
          <div
            aria-hidden
            className="fixed inset-0 z-overlay bg-foreground/40 backdrop-blur-sm lg:hidden"
            onClick={() => setDrawerOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            className="fixed inset-y-0 left-0 z-sidebar w-72 max-w-[85vw] border-r border-border bg-surface shadow-modal lg:hidden"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              {brand ?? <span className="text-sm font-semibold text-foreground">Menu</span>}
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close navigation"
                onClick={() => setDrawerOpen(false)}
              >
                <X className="size-4" />
              </Button>
            </div>
            <div className="h-[calc(100%-3.5rem)] overflow-y-auto">
              <Sidebar groups={groups} currentPath={pathname} onNavigate={closeDrawer} collapsed={false} />
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

/** Fallback header content when no `header` slot is supplied. */
function ShellHeader() {
  return (
    <span className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
      <Link href="/" className="hover:text-foreground">
        AppTemplate
      </Link>
    </span>
  );
}

