"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

type NativeTextareaProps = React.ComponentProps<"textarea">;

/**
 * Multiline text input.
 *
 * Rows default to 4 and the field grows vertically rather than horizontally.
 * The `error` prop applies the same accessible error treatment as `Input`.
 */
const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  NativeTextareaProps & { error?: boolean }
>(({ className, error, disabled, rows = 4, ...props }, ref) => {
  return (
    <textarea
      rows={rows}
      className={cn(
        "flex w-full resize-y rounded-md border border-border bg-background px-3 py-2 text-sm",
        "placeholder:text-muted-foreground",
        "transition-[border-color,box-shadow] duration-150",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-1",
        "min-h-[80px]",
        error && "border-danger ring-2 ring-danger/30",
        "disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-surface-secondary",
        className
      )}
      aria-invalid={error ? true : undefined}
      disabled={disabled}
      ref={ref}
      {...props}
    />
  );
});
Textarea.displayName = "Textarea";

export { Textarea };