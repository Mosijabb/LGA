"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import type { PageHeaderProps } from "@/types/layout";

/**
 * Canonical page heading.
 *
 * Renders breadcrumbs, title, description and optional actions/metadata in a
 * single consistent block. Deliberately exported separately from `Header`
 * (which is a bar spanning the viewport) so pages can compose headings
 * freely without repeating markup.
 */
export function PageHeader({
  title,
  description,
  breadcrumbs,
  actions,
  metadata,
  className,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between",
        className
      )}
    >
      <div className="min-w-0 space-y-1.5">
        {breadcrumbs && breadcrumbs.length > 0 ? (
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            {breadcrumbs.map((crumb, index) => (
              <span key={crumb.href} className="flex items-center gap-1.5">
                {index > 0 ? <span aria-hidden>/</span> : null}
                <Link
                  href={crumb.href}
                  className="rounded-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                >
                  {crumb.label}
                </Link>
              </span>
            ))}
          </nav>
        ) : null}
        <h1 className="text-2xl font-semibold leading-tight tracking-tight text-foreground">
          {title}
        </h1>
        {description ? (
          <p className="max-w-prose text-sm text-muted-foreground">{description}</p>
        ) : null}
        {metadata ? (
          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
            {metadata}
          </div>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}

PageHeader.displayName = "PageHeader";
