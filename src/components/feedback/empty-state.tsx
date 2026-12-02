"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Empty state — shown when a view has no data to display.
 *
 * Deliberately minimal: an optional icon, a title, an optional description,
 * and an optional action. Callers compose the action from existing components
 * (`<Button>`, `<Link>`) rather than passing loose `onClick` props.
 *
 * @example
 * ```tsx
 * <EmptyState
 *   icon={<FolderIcon />}
 *   title="No projects yet"
 *   description="Create your first project to get started."
 * >
 *   <Button>Create project</Button>
 * </EmptyState>
 * ```
 */
export interface EmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  description?: string;
  /** Optional icon rendered above the title. */
  icon?: React.ReactNode;
  /** Optional content rendered below the description (usually a Button). */
  action?: React.ReactNode;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-surface-secondary/40 px-6 py-12 text-center",
        className
      )}
      {...props}
    >
      {icon ? (
        <div className="flex size-12 items-center justify-center rounded-full bg-surface text-muted-foreground">
          {icon}
        </div>
      ) : null}
      <div className="space-y-1.5">
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
        {description ? (
          <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action ? <div className="pt-2">{action}</div> : null}
    </div>
  );
}

EmptyState.displayName = "EmptyState";