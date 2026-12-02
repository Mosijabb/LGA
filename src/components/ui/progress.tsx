import * as React from "react";
import * as ProgressPrimitive from "@radix-ui/react-progress";

import { cn } from "@/lib/utils";

/**
 * Determinate progress bar.
 *
 * Radix sets `aria-valuenow` / `aria-valuemin` / `aria-valuemax` so the value
 * is exposed to assistive technology. Pass `value={null}` for an indeterminate
 * state, where Radix omits the value attributes.
 *
 * @example
 * ```tsx
 * <Progress value={42} aria-label="Uploading" />
 * <Progress value={null} aria-label="Working" />
 * ```
 */
const Progress = React.forwardRef<
  React.ElementRef<typeof ProgressPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root>
>(({ className, value, ...props }, ref) => (
  <ProgressPrimitive.Root
    ref={ref}
    className={cn(
      "relative h-2 w-full overflow-hidden rounded-full bg-border",
      className
    )}
    value={value}
    {...props}
  >
    <ProgressPrimitive.Indicator
      className="h-full w-full flex-1 bg-primary transition-[width] duration-200 ease-out"
      style={{ transform: `translateX(-${100 - (value ?? 0)}%)` }}
    />
  </ProgressPrimitive.Root>
));
Progress.displayName = "Progress";

export { Progress };