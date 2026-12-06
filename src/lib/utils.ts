import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Merge arbitrary class names with Tailwind deduplication.
 *
 * `clsx` handles conditionals and arrays; `twMerge` resolves conflicting
 * Tailwind classes (last one wins). Use this everywhere instead of ad-hoc
 * string concatenation so the design tokens stay consistent.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Format a date (Date or ISO/string) as a localized, human-readable value.
 */
export function formatDateTime(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d);
}