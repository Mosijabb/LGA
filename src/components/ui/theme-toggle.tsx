"use client";

import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";

import { useHydrated } from "@/hooks/useHydrated";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type ThemePreference = "light" | "dark" | "system";

const OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

/**
 * Light / dark / system theme switcher.
 *
 * Persists through `next-themes` (localStorage + OS preference by default) and
 * hydrates server-side with `suppressHydrationWarning` on `<html>`, so there is
 * no flash of the wrong theme on load.
 *
 * Rendering the trigger only after mount avoids the hydration mismatch that a
 * `useTheme()` read on the server would cause.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { setTheme, theme } = useTheme();
  // Until the client has hydrated, render a stable, hydration-safe placeholder.
  // `next-themes` reads localStorage/OS preference on the client, so the server
  // and first client render must agree; both fall back to "system" here.
  const mounted = useHydrated();
  const current = mounted ? (theme ?? "system") : "system";
  const currentOption = OPTIONS.some((o) => o.value === current)
    ? current
    : "system";
  const ActiveIcon = OPTIONS.find((o) => o.value === currentOption)?.icon ?? Monitor;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Theme (currently ${currentOption})`}
          className={cn(className)}
        >
          <ActiveIcon className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Theme</DropdownMenuLabel>
        {OPTIONS.map(({ value, label, icon: Icon }) => (
          <DropdownMenuItem
            key={value}
            onClick={() => setTheme(value)}
            data-state={mounted && current === value ? "checked" : undefined}
            className="gap-2"
          >
            <Icon className="size-4" />
            {label}
            {mounted && current === value ? <CheckIcon className="ml-auto size-4" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className={className}>
      <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

ThemeToggle.displayName = "ThemeToggle";
