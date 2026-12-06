"use client";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { AttentionItem } from "./types";

interface AttentionSectionProps {
  items: AttentionItem[];
}

export function AttentionSection({ items }: AttentionSectionProps) {
  if (items.length === 0) {
    return (
      <section className="rounded-lg border border-border bg-surface p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-section-heading text-foreground">Needs your attention</h2>
          <Badge variant="success">All clear</Badge>
        </div>
        <p className="mt-2 text-body text-muted-foreground">Nothing needs you right now.</p>
      </section>
    );
  }

  return (
    <section className="rounded-lg border border-border bg-surface p-4">
      <h2 className="text-section-heading text-foreground mb-3">Needs your attention</h2>
      <div className="space-y-2">
        {items.slice(0, 8).map((item) => (
          <AttentionItemRow key={item.id} item={item} />
        ))}
        {items.length > 8 && (
          <div className="pt-2">
            <Button variant="ghost" size="sm" asChild>
              <Link href="/activity">View all {items.length} items →</Link>
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

function AttentionItemRow({ item }: { item: AttentionItem }) {
  const priorityColors = {
    high: "border-l-3 border-l-danger",
    medium: "border-l-3 border-l-warning",
    low: "border-l-3 border-l-info",
  };

  return (
    <div className={`flex items-center gap-3 p-3 rounded-md bg-surface-secondary ${priorityColors[item.priority]} transition-colors hover:bg-surface-elevated`}>
      <div className="flex-1 min-w-0">
        <p className="text-body font-medium text-foreground truncate">{item.title}</p>
        <p className="text-body-small text-muted-foreground truncate">{item.description}</p>
      </div>
      <Button variant="primary" size="sm" asChild>
        <Link href={item.action.href}>{item.action.label}</Link>
      </Button>
    </div>
  );
}