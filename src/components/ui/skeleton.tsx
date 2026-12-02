"use client";

import { cn } from "@/lib/utils";

/**
 * Blocky placeholder shape that pulses to signal "loading".
 *
 * Use the `className` prop to mirror the shape of the content being loaded
 * (e.g. `h-4 w-24` for a title line). Never place real content inside.
 */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("animate-pulse bg-border-subtle rounded-md", className)} {...props} />;
}

Skeleton.displayName = "Skeleton";