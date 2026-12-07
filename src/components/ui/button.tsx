"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Button variants, built with class-variance-authority so the style matrix
 * stays in one place and never drifts between call sites.
 *
 * Matches reference design:
 * - Height 34px (h-8.5), radius 6px (rounded-sm)
 * - Primary: indigo background, white text, hover darker indigo
 * - Default: white background, border, hover sunken
 * - Ghost: transparent, hover sunken
 * - Icon size: 34x34
 */
const buttonVariants = cva(
  // base
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-sm text-label font-medium " +
    "transition-[color,background-color,border-color,box-shadow,opacity] duration-150 " +
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background " +
    "disabled:pointer-events-none disabled:opacity-45 " +
    "dark:ring-offset-background",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground hover:bg-primary-hover shadow-subtle border border-primary",
        default:
          "bg-card text-foreground hover:bg-sunken border border-border shadow-subtle",
        secondary:
          "bg-card text-foreground hover:bg-sunken border border-border shadow-subtle",
        outline:
          "border border-border bg-transparent text-foreground hover:bg-sunken",
        ghost: "bg-transparent text-text-2 hover:bg-sunken border border-transparent shadow-none",
        danger: "text-destructive bg-transparent hover:bg-sunken border border-transparent shadow-none",
        link: "bg-transparent text-primary underline-offset-4 hover:underline",
      },
      size: {
        sm: "h-7.5 px-2.5 text-body-small",
        md: "h-[34px] px-[13px] text-label",
        lg: "h-11 px-6 text-base",
        icon: "h-[34px] w-[34px]",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  /** Renders a Radix `Slot` so an anchor or child can be the interactive element. */
  asChild?: boolean;
  /** Replaces the children with a spinner and disables the control. */
  loading?: boolean;
  /** Accessible label announced while `loading` is true. */
  loadingText?: string;
  /** React 19 passes `ref` as a regular prop; it is forwarded to the element. */
  ref?: React.Ref<HTMLButtonElement>;
}

/**
 * The one and only button control for the template.
 *
 * @example
 * ```tsx
 * <Button>Save changes</Button>
 * <Button variant="outline" size="lg">Cancel</Button>
 * <Button loading loadingText="Saving…">Submit</Button>
 * ```
 */
export function Button({
  className,
  variant = "primary",
  size = "md",
  asChild = false,
  loading = false,
  loadingText,
  disabled,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : "button";

  // A loading button is always disabled to prevent duplicate submissions,
  // which would otherwise double-bill an AI request or duplicate a write.
  const isDisabled = disabled || loading;

  const content = loading ? (
    <>
      <Loader2 aria-hidden className="size-4 animate-spin" />
      <span>{loadingText ?? children}</span>
    </>
  ) : (
    children
  );

  return (
    <Comp
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={isDisabled}
      type={type}
      aria-busy={loading || undefined}
      {...props}
    >
      {content}
    </Comp>
  );
}

Button.displayName = "Button";

export { buttonVariants };