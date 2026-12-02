"use client";

import * as React from "react";
import { AlertCircle } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Error state for a failed or unavailable view.
 *
 * Replaces a blank screen so the failure is legible, and offers an explicit
 * recovery action. `retry` is an optional callback that triggers a refetch or
 * navigation back to a safe state.
 *
 * @example
 * ```tsx
 * <ErrorState
 *   title="Couldn't load your data"
 *   description="Check your connection and try again."
 *   onRetry={refetch}
 * />
 * ```
 */
export interface ErrorStateProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  description?: string;
  onRetry?: () => void;
  retryLabel?: string;
  /** Optional icon; defaults to a muted warning triangle. */
  icon?: React.ReactNode;
}

export function ErrorState({
  title,
  description,
  onRetry,
  retryLabel = "Try again",
  icon,
  className,
  ...props
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-lg border border-danger/30 bg-danger/5 px-6 py-12 text-center",
        className
      )}
      {...props}
    >
      <div className="flex size-12 items-center justify-center rounded-full bg-danger/10 text-danger">
        {icon ?? <AlertCircle className="size-6" aria-hidden />}
      </div>
      <div className="space-y-1.5">
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        {description ? (
          <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 inline-flex h-9 items-center justify-center rounded-md border border-border bg-background px-3 text-sm font-medium text-foreground transition-colors hover:bg-surface-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2"
        >
          {retryLabel}
        </button>
      ) : null}
    </div>
  );
}

ErrorState.displayName = "ErrorState";