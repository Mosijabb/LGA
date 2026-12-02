"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/**
 * Small status pill.
 *
 * Colours are mapped to semantic tokens, so a `variant="success"` badge flips
 * correctly in dark mode without any component-level branching.
 */
const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
  {
    variants: {
      variant: {
        neutral: "bg-surface-secondary text-muted-foreground border border-border",
        primary: "bg-primary/10 text-primary border border-primary/20",
        success: "bg-success/15 text-success border border-success/25",
        warning: "bg-warning/15 text-warning border border-warning/25",
        danger: "bg-danger/15 text-danger border border-danger/25",
        outline: "text-muted-foreground border border-border",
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
 * Renders a `<div>`; use `<span>` semantics by passing `as` or replacing the
 * root element when the badge must be inline content.
 */
export function Badge({ className, variant = "neutral", ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

Badge.displayName = "Badge";

export { badgeVariants };