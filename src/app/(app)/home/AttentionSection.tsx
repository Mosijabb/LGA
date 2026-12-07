import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { HomeCard, listRow } from "./home-card";
import type { AttentionItem } from "./types";

const PRIORITY_DOT: Record<AttentionItem["priority"], string> = {
  high: "bg-destructive",
  medium: "bg-warning",
  low: "bg-primary",
};

export function AttentionSection({ items, limit = 6 }: { items: AttentionItem[]; limit?: number }) {
  return (
    <HomeCard
      title="Needs your attention"
      hint={items.length === 0 ? <Badge variant="success">All clear</Badge> : `${items.length} items`}
    >
      {items.length === 0 ? (
        <p className="border-t border-line-soft px-4 py-6 text-center text-muted-foreground">Nothing needs you right now.</p>
      ) : (
        <div>
          {items.slice(0, limit).map((item) => (
            <div key={item.id} className={cn(listRow, "hover:bg-transparent")}>
              <span aria-hidden className={cn("size-2 flex-none rounded-full", PRIORITY_DOT[item.priority])} />
              <span className="sr-only">{item.priority} priority:</span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-[560] text-foreground">{item.title}</div>
                <div className="truncate text-[12.5px] text-muted-foreground">{item.description}</div>
              </div>
              <Button variant="default" size="sm" asChild>
                <Link href={item.action.href}>{item.action.label}</Link>
              </Button>
            </div>
          ))}
          {items.length > limit ? (
            <div className="border-t border-line-soft px-4 py-2.5">
              <Link href="/activity" className="text-[13px] font-medium text-primary hover:underline">
                View all {items.length} items
              </Link>
            </div>
          ) : null}
        </div>
      )}
    </HomeCard>
  );
}
