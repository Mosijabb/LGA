"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import type { PageHeaderProps } from "@/types/layout";

/**
 * Canonical page heading.
 *
 * Matches reference design:
 * - h1 22px weight 650, letter-spacing -0.02em
 * - Gray subtitle
 * - Primary action button on the right
 * - Breadcrumb above title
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
        "flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between sm:gap-4",
        className
      )}
    >
      <div className="min-w-0 space-y-2">
        {breadcrumbs && breadcrumbs.length > 0 ? (
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-[13.5px] text-muted-foreground">
            {breadcrumbs.map((crumb, index) => (
              <span key={crumb.href} className="flex items-center gap-2">
                {index > 0 ? <span aria-hidden="true">/</span> : null}
                <Link
                  href={crumb.href}
                  className="rounded-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {crumb.label}
                </Link>
              </span>
            ))}
          </nav>
        ) : null}
        <h1 className="text-page-title text-foreground">{title}</h1>
        {description ? (
          <p className="text-muted-foreground">{description}</p>
        ) : null}
        {metadata ? (
          <div className="flex flex-wrap gap-2 text-body-small text-muted-foreground">
            {metadata}
          </div>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-3">{actions}</div>
      ) : null}
    </div>
  );
}

PageHeader.displayName = "PageHeader";
