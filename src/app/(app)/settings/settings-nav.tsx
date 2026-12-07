"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Database, SlidersHorizontal } from "lucide-react";

import { cn } from "@/lib/utils";

const SECTIONS = [
  { href: "/settings/preferences", label: "Job preferences", icon: SlidersHorizontal },
  { href: "/settings/sources", label: "Job sources", icon: Database },
] as const;

/** Tabs between the Settings sub-pages. Each tab is a real page (deep-linkable). */
export function SettingsNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Settings sections" className="border-b border-border">
      <ul className="-mb-px flex gap-1 overflow-x-auto" role="list">
        {SECTIONS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-10 items-center gap-2 whitespace-nowrap border-b-2 px-3 text-[13.5px] font-medium transition-colors",
                  active
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
                )}
              >
                <Icon className="size-4" aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
