"use client";

import { cn } from "@/lib/utils";
import type { SectionProps } from "@/types/layout";

/**
 * Semantic content section.
 *
 * Two composition helpers are provided rather than a single generic wrapper:
 * `Section` renders the heading + content and `SectionToolbar` renders
 * right-aligned controls. This keeps call sites readable and avoids a
 * generic component with booleans for every layout combination.
 */
export function Section({
  title,
  description,
  actions,
  toolbar,
  children,
  className,
  card = false,
  flush = false,
}: SectionProps) {
  if (card) {
    return (
      <section
        className={cn(
          "overflow-hidden rounded-[12px] border border-border bg-card shadow-[var(--shadow)]",
          className
        )}
      >
        {title || description || actions ? (
          <div className="flex flex-wrap items-start gap-x-3 gap-y-2 px-4 pb-3 pt-3.5">
            <div className="min-w-[min(100%,18rem)] flex-1">
              {title ? (
                <h2 className="text-[14px] font-[620] tracking-[-0.005em] text-foreground">{title}</h2>
              ) : null}
              {description ? (
                <p className="mt-0.5 max-w-prose text-[13px] text-muted-foreground">{description}</p>
              ) : null}
            </div>
            {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
          </div>
        ) : null}
        {toolbar ? <div className="flex flex-wrap items-center gap-2 px-4 pb-3">{toolbar}</div> : null}
        <div className={flush ? "border-t border-line-soft" : "px-4 pb-4"}>{children}</div>
      </section>
    );
  }

  return (
    <section className={cn("flex flex-col gap-3", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          {title ? (
            <h2 className="text-[14px] font-[620] tracking-[-0.005em] text-foreground">
              {title}
            </h2>
          ) : null}
          {description ? (
            <p className="max-w-prose text-[13px] text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {toolbar ? <div className="flex flex-wrap items-center gap-2">{toolbar}</div> : null}
      {children}
    </section>
  );
}

Section.displayName = "Section";

/** Right-aligned controls grouped into a toolbar row. */
export function SectionToolbar({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex flex-wrap items-center justify-end gap-2", className)}
      {...props}
    >
      {children}
    </div>
  );
}

SectionToolbar.displayName = "SectionToolbar";
