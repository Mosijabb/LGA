"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/**
 * Small status pill.
 *
 * Matches reference design:
 * - Height 22px, 12px text, pill shape (rounded-full)
 * - Soft color variants (primary-soft, success-soft, warning-soft, destructive-soft)
 * - Neutral variant uses sunken background
 */
const badgeVariants = cva(
  "inline-flex items-center gap-1.5 h-[22px] rounded-full px-2 text-[12px] font-medium whitespace-nowrap",
  {
    variants: {
      variant: {
        neutral: "bg-sunken text-[var(--text-2)]",
        primary: "bg-primary-soft text-primary",
        success: "bg-success-soft text-success",
        warning: "bg-warning-soft text-warning",
        danger: "bg-destructive-soft text-destructive",
        outline: "text-muted-foreground border border-border bg-transparent",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

/**
 * Status / category pill.
 *
 * Renders a `<span>` for inline semantics.
 */
export function Badge({ className, variant = "neutral", ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

Badge.displayName = "Badge";

export { badgeVariants };