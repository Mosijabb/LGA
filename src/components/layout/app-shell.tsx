"use client";

import { LogOut, Menu, Search, Settings, User, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  actions,
  className,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchRef = useRef<HTMLInputElement>(null);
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
      "/reports": "Reports",
      "/matches": "Fit assessments",
      "/job-sources": "Job sources",
      "/settings/preferences": "Job preferences",
      "/settings": "Settings",
    };
    // Exact match first
    if (pathMap[path]) return pathMap[path];
    // Prefix match for nested routes (e.g., /settings/preferences -> Settings)
    for (const [key, label] of Object.entries(pathMap)) {
      if (key !== "/" && path.startsWith(`${key}/`)) return label;
    }
    return "LGA";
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

  // Cmd/Ctrl+K focuses the global search, as the hint in the field promises.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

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
      <div className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-sidebar lg:flex lg:w-60 lg:flex-col">
        <div className="min-h-0 flex-1">{navContent}</div>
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
              <Sidebar groups={groups} currentPath={pathname} onNavigate={closeDrawer} showBrand={false} className="w-full border-r-0" />
            </div>
          </div>
        </>
      ) : null}

      {/* Main content area */}
      <div className="lg:pl-60 flex min-w-0 flex-1 flex-col">
        {/* Sticky top bar - 56px, translucent with blur, 1px bottom border */}
        <header className="sticky top-0 z-20 flex h-[56px] items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-[10px] backdrop-saturate-[1.4] sm:px-7">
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
            <Link href="/" className="hidden transition-colors hover:text-foreground sm:inline">
              LGA
            </Link>
            <span aria-hidden="true" className="hidden sm:inline">/</span>
            <span className="truncate font-semibold text-foreground" aria-current="page">{header ?? pageLabel}</span>
          </nav>

          {/* Global search: Enter opens Jobs filtered by the query. */}
          <form
            role="search"
            className="relative ml-auto w-full max-w-[360px] flex-1"
            onSubmit={(e) => {
              e.preventDefault();
              const q = searchQuery.trim();
              router.push(q ? `/jobs?q=${encodeURIComponent(q)}` : "/jobs");
            }}
          >
            <Search className="ic absolute left-[11px] top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              ref={searchRef}
              type="search"
              placeholder="Search roles, employers, skills"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 bg-card pl-[34px] pr-14 shadow-[var(--shadow)]"
              aria-label="Search jobs"
            />
            <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 items-center rounded-[5px] border border-border bg-background px-1.5 py-px text-[11.5px] font-medium text-muted-foreground sm:flex">
              Ctrl K
            </kbd>
          </form>

          {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}

          {/* Avatar right */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-primary-soft text-[12px] font-[650] text-primary transition-colors hover:bg-primary-line"
                aria-label="Account menu"
              >
                MJ
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem asChild>
                <Link href="/cv">
                  <User className="size-4" aria-hidden /> CV and Profile
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/settings">
                  <Settings className="size-4" aria-hidden /> Settings
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={async () => {
                  await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
                  router.replace("/login");
                  router.refresh();
                }}
              >
                <LogOut className="size-4" aria-hidden /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        {/* Page container: padding 28px, max-width 1480px */}
        <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-5 sm:px-7 sm:py-7">
          {children}
        </main>
      </div>
    </div>
  );
}

