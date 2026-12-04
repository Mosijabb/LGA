// ---------------------------------------------------------------------------
// PageSkeleton — instant route-transition placeholder
// ---------------------------------------------------------------------------
// Rendered by `loading.tsx` files so navigation shows structure immediately
// instead of a frozen screen while the server renders the page.
import { cn } from "@/lib/utils";

function Bar({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-surface-secondary", className)} />;
}

export function PageSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="space-y-2">
        <Bar className="h-6 w-56" />
        <Bar className="h-4 w-80" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Bar key={i} className="h-24" />
        ))}
      </div>
      <div className="overflow-hidden rounded-md border border-border bg-surface">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 border-b border-border px-3 py-3 last:border-b-0">
            <Bar className="size-8 shrink-0 rounded-md" />
            <Bar className="h-4 flex-1" />
            <Bar className="h-4 w-24" />
            <Bar className="h-4 w-12" />
          </div>
        ))}
      </div>
    </div>
  );
}
