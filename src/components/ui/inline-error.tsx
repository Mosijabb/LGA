"use client";

import { AlertCircle, RefreshCw, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface InlineErrorProps {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  onDismiss?: () => void;
  className?: string;
}

export function InlineError({ message, onRetry, retryLabel = "Retry", onDismiss, className }: InlineErrorProps) {
  return (
    <div
      className={cn(
        "relative flex items-start gap-3 p-3 rounded-md bg-danger/10 border border-danger/25",
        "text-sm text-danger",
        className
      )}
      role="alert"
    >
      <AlertCircle className="size-4 shrink-0 mt-0.5" aria-hidden />
      <div className="flex-1 min-w-0">
        <p className="font-medium">{message}</p>
        {(onRetry || onDismiss) && (
          <div className="mt-2 flex items-center gap-2">
            {onRetry && (
              <Button variant="outline" size="sm" onClick={onRetry}>
                <RefreshCw className="size-3.5 mr-1.5" aria-hidden />
                {retryLabel}
              </Button>
            )}
            {onDismiss && (
              <Button variant="ghost" size="icon" onClick={onDismiss} aria-label="Dismiss">
                <X className="size-3.5" />
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}