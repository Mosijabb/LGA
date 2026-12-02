"use client";

import * as React from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";

import { cn } from "@/lib/utils";

/**
 * Non-modal floating panel built on the Radix Popover primitive.
 *
 * Use Popover for content anchored to a trigger that should not trap focus
 * (filters, color pickers, contextual actions). For blocking dialogs use
 * `dialog.tsx` instead. The panel stays open on outside click and Escape by
 * default — no backdrop is rendered.
 */
const Popover = PopoverPrimitive.Root;
const PopoverTrigger = PopoverPrimitive.Trigger;

const PopoverContent = React.forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>
>(({ className, align = "start", sideOffset = 6, ...props }, ref) => (
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content
      ref={ref}
      align={align}
      sideOffset={sideOffset}
      className={cn(
        "z-modal w-72 rounded-md border border-border bg-surface-elevated p-4 shadow-modal",
        "data-[state=open]:animate-in data-[state=closed]:animate-out",
        "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
        "data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2",
        className
      )}
      {...props}
    />
  </PopoverPrimitive.Portal>
));
PopoverContent.displayName = "PopoverContent";

/** Simple labelled wrapper for the popover's header. */
function PopoverHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-1", className)} {...props} />;
}
PopoverHeader.displayName = "PopoverHeader";

/** Simple labelled wrapper for the popover's body content. */
function PopoverBody({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("mt-3 space-y-2", className)} {...props} />;
}
PopoverBody.displayName = "PopoverBody";

export { Popover, PopoverTrigger, PopoverContent, PopoverHeader, PopoverBody };
