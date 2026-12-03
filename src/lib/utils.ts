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