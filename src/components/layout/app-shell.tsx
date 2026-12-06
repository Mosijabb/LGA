"use client";

import { Menu, X, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sidebar } from "@/components/layout/sidebar";
import { cn } from "@/lib/utils";
import type { AppShellProps } from "@/types/layout";

/**
 * The responsive application shell.
 *
 * Matches reference design:
 * - Sidebar 240px, white, 1px right border, sticky full height
 * - Sticky top bar 56px, translucent background with blur, 1px bottom border
 * - Breadcrumb left, search input (with Ctrl K hint) and avatar right
 * - Page container: padding 28px, max-width 1480px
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
  const [searchQuery, setSearchQuery] = useState("");

  const closeDrawer = () => setDrawerOpen(false);

  const getPageLabel = (path: string): string => {
    const pathMap: Record<string, string> = {
      "/": "Home",
      "/jobs": "Jobs",
      "/applications": "Applications",
      "/pipeline": "Pipeline",
      "/discover": "Discover",
      "/cv": "CV and Profile",
      "/activity": "Activity",
      "/settings": "Settings",
    };
    // Exact match first
    if (pathMap[path]) return pathMap[path];
    // Prefix match for nested routes (e.g., /settings/preferences -> Settings)
    for (const [key, label] of Object.entries(pathMap)) {
      if (key !== "/" && path.startsWith(`${key}/`)) return label;
    }
    return "Overview";
  };

  const pageLabel = getPageLabel(pathname);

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
    <Sidebar groups={groups} currentPath={pathname} onNavigate={closeDrawer} />
  );

  return (
    <div className={cn("min-h-dvh bg-background", className)}>
      {/* Sidebar - fixed on desktop, drawer on mobile */}
      <div className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-sidebar lg:flex lg:flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto">{navContent}</div>
      </div>

      {/* Mobile drawer */}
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
            className="fixed inset-y-0 left-0 z-sidebar w-72 max-w-[85vw] border-r border-border bg-card shadow-[var(--shadow-pop)] lg:hidden"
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
              <Sidebar groups={groups} currentPath={pathname} onNavigate={closeDrawer} />
            </div>
          </div>
        </>
      ) : null}

      {/* Main content area */}
      <div className="lg:pl-60 flex min-w-0 flex-1 flex-col">
        {/* Sticky top bar - 56px, translucent with blur, 1px bottom border */}
        <header className="sticky top-0 z-20 flex h-[56px] items-center gap-3 px-7 border-b border-border bg-background/86 backdrop-blur-[10px] backdrop-saturate-[1.4]">
          {/* Mobile menu button */}
          <Button
            variant="ghost"
            size="icon"
            aria-label="Open navigation"
            className="lg:hidden"
            onClick={() => setDrawerOpen(true)}
          >
            <Menu className="size-5" />
          </Button>

          {/* Breadcrumb left */}
          <nav className="flex min-w-0 items-center gap-2 text-[13.5px] text-muted-foreground" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-foreground transition-colors font-medium text-foreground">
              LGA
            </Link>
            <span aria-hidden="true">/</span>
            <span className="truncate font-medium text-foreground">{header ?? pageLabel}</span>
          </nav>

          {/* Search input with Ctrl K hint */}
          <div className="relative flex-1 max-w-[360px] ml-auto lg:max-w-[46vw]">
            <Search className="ic absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              placeholder="Search roles, employers, skills"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 pl-10 pr-20 bg-card border-border shadow-[var(--shadow)]"
              aria-label="Search roles"
            />
            <kbd className="hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 items-center gap-1 px-1.5 py-0.5 text-[11.5px] font-medium text-muted-foreground border border-border rounded-[5px] bg-muted">
              <span>⌘</span>K
            </kbd>
          </div>

          {/* Avatar right */}
          <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary font-semibold text-[12px]" title="Profile" aria-label="Profile">
            MJ
          </div>
        </header>

        {/* Page container: padding 28px, max-width 1480px */}
        <main className="flex-1 w-full max-w-[1480px] mx-auto px-7 py-7">
          {children}
        </main>
      </div>
    </div>
  );
}

