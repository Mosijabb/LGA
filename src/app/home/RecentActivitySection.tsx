"use client";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/feedback/empty-state";
import Link from "next/link";
import { ChevronRight, MessageSquare, FileText, TrendingUp, RefreshCw } from "lucide-react";
import { ActivityItem } from "./types";

interface RecentActivitySectionProps {
  activities: ActivityItem[];
}

export function RecentActivitySection({ activities }: RecentActivitySectionProps) {
  const recent = activities.slice(0, 10);

  return (
    <section className="rounded-lg border border-border bg-surface p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-section-heading text-foreground">Recent AI activity</h2>
        <Button variant="ghost" size="sm" asChild>
          <Link href="/activity">
            View all <ChevronRight className="h-3.5 w-3.5 ml-1" />
          </Link>
        </Button>
      </div>
      {recent.length === 0 ? (
        <EmptyState
          title="No activity yet"
          description="Run automation or assess jobs to see activity here."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/jobs">Discover jobs</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-2">
          {recent.map((activity) => (
            <ActivityItemRow key={activity.id} activity={activity} />
          ))}
        </div>
      )}
    </section>
  );
}

function ActivityItemRow({ activity }: { activity: ActivityItem }) {
  const typeIcons = {
    application: MessageSquare,
    document: FileText,
    match: TrendingUp,
    automation: RefreshCw,
  };
  const Icon = typeIcons[activity.type as keyof typeof typeIcons] ?? MessageSquare;

  return (
    <Link href={activity.href} className="flex items-center gap-3 p-2.5 rounded-md hover:bg-surface-secondary transition-colors">
      <Icon className="size-4.5 text-muted-foreground shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-body font-medium text-foreground truncate">{activity.title}</p>
        <p className="text-body-small text-muted-foreground truncate">{activity.description}</p>
      </div>
      <time className="text-body-small text-muted-foreground shrink-0" dateTime={activity.timestamp}>
        {new Date(activity.timestamp).toLocaleString()}
      </time>
    </Link>
  );
}