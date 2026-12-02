import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Spinner with an accessible label.
 *
 * Renders `role="status"` so screen readers announce "loading" when it first
 * appears. Provide `label` to control the announcement; `loading` as the
 * default keeps the message meaningful in most call sites.
 */
export interface SpinnerProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Announced text for assistive technology. */
  label?: string;
  size?: "sm" | "md" | "lg";
}

const SIZES = {
  sm: "size-4",
  md: "size-5",
  lg: "size-6",
} as const;

export function Spinner({ label = "Loading", className, size = "md", ...props }: SpinnerProps) {
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn("relative inline-block", SIZES[size], className)}
      {...props}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={cn("size-full animate-spin text-current")}
      >
        <circle
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="3"
          className="opacity-25"
        />
        <path
          d="M12 2a10 10 0 0 1 10 10"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
      <span className="sr-only">{label}</span>
    </span>
  );
}

Spinner.displayName = "Spinner";