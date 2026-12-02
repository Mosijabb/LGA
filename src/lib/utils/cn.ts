import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Merge Tailwind classes and conditional class values.
 *
 * `clsx` handles conditionals/arrays/objects, `tailwind-merge` resolves
 * conflicts so a consumer's `className` always wins over the default.
 *
 * @example
 * ```tsx
 * <div className={cn("p-4", className && isActive && "bg-primary")} />
 * ```
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}