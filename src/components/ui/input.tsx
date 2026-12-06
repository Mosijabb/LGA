"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

type NativeInputProps = React.ComponentProps<"input">;

/**
 * Text input.
 *
 * Matches reference design:
 * - Height 34px (h-[34px]), radius 6px (rounded-[6px])
 * - White background, border, subtle shadow
 * - Focus ring with primary color
 *
 * The `error` prop surfaces a visible error state and wires the matching
 * `aria-invalid` / `aria-describedby` attributes for assistive technology.
 * The surrounding `FormField` owns the description wiring.
 */
const Input = React.forwardRef<HTMLInputElement, NativeInputProps & { error?: boolean }>(
  ({ className, type, error, disabled, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "h-[34px] w-full rounded-[6px] border border-border bg-card px-3 py-2 text-label shadow-[var(--shadow)]",
          "placeholder:text-muted-foreground",
          "transition-[border-color,box-shadow] duration-150",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1",
          error && "border-destructive ring-2 ring-destructive/30",
          "disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-muted",
          className
        )}
        aria-invalid={error ? true : undefined}
        disabled={disabled}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export { Input };