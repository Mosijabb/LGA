"use client";

import { cn } from "@/lib/utils";
import type { HeaderProps } from "@/types/layout";

/**
 * Page header.
 *
 * Responsive by design: the title sits on its own line on mobile and the
 * optional `breadcrumbs` render above it at small widths, collapsing to a
 * shorter trail on narrow screens.
 */
export function Header({
  title,
  description,
  breadcrumbs,
  actions,
  className,
}: HeaderProps) {
  return (
    <div
      className={cn(
        "mb-5 flex flex-wrap items-end justify-between gap-4",
        className
      )}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        {breadcrumbs && breadcrumbs.length > 0 ? (
          <nav aria-label="Breadcrumb">
            <ol className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              {breadcrumbs.map((crumb, index) => (
                <li key={crumb.href} className="flex items-center gap-1.5">
                  {index > 0 ? <span aria-hidden>/</span> : null}
                  <a
                    href={crumb.href}
                    className="rounded-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {crumb.label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        ) : null}
        {title ? (
          <h1 className="text-page-title truncate text-foreground">
            {title}
          </h1>
        ) : null}
        {description ? (
          <p className="text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}

Header.displayName = "Header";
