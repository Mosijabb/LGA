"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

const alertStyles = {
  neutral: "bg-surface-secondary border-border text-foreground",
  primary: "bg-primary/10 border-primary/25 text-foreground",
  success: "bg-success/15 border-success/25 text-foreground",
  warning: "bg-warning/15 border-warning/25 text-foreground",
  danger: "bg-danger/15 border-danger/25 text-foreground",
} as const;

interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: keyof typeof alertStyles;
}

export function Alert({ className, variant = "neutral", ...props }: AlertProps) {
  return <div className={cn("rounded-lg border px-4 py-3", alertStyles[variant], className)} role="alert" {...props} />;
}

export function AlertTitle({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("font-medium text-sm", className)} {...props} />;
}

export function AlertDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <div className={cn("mt-1 text-sm text-muted-foreground", className)} {...props} />;
}
