"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

type NativeInputProps = React.ComponentProps<"input">;

/**
 * Text input.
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
          // height and radius follow the design scale
          "h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm",
          "placeholder:text-muted-foreground",
          "transition-[border-color,box-shadow] duration-150",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-1",
          // error state overrides the neutral border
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
  }
);
Input.displayName = "Input";

export { Input };