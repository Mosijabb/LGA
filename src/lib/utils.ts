import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge does not know the project's custom type utilities
 * (globals.css), so it treated e.g. `text-label` as a text colour and dropped
 * `text-primary-foreground` next to it. Register them as font sizes.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        { text: ["page-title", "section-heading", "body", "body-small", "caption", "label"] },
      ],
    },
  },
});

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