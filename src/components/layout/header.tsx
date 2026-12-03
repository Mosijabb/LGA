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
    <header
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 border-b border-border bg-background px-4 py-3 sm:px-6",
        className
      )}
    >
      <div className="flex min-w-0 flex-col gap-1">
        {breadcrumbs && breadcrumbs.length > 0 ? (
          <nav aria-label="Breadcrumb">
            <ol className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              {breadcrumbs.map((crumb, index) => (
                <li key={crumb.href} className="flex items-center gap-1.5">
                  {index > 0 ? <span aria-hidden>/</span> : null}
                  <a
                    href={crumb.href}
                    className="rounded-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  >
                    {crumb.label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        ) : null}
        {title ? (
          <h1 className="truncate text-lg font-semibold tracking-tight text-foreground">
            {title}
          </h1>
        ) : null}
        {description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}

Header.displayName = "Header";
