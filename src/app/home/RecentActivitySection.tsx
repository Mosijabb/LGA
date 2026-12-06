import Link from "next/link";

import { CardHead } from "./home-card";
import type { ActivityItem } from "./types";

interface RecentActivitySectionProps {
  activities: ActivityItem[];
  limit?: number;
}

function when(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const yesterday = new Date(now.getTime() - 86_400_000).toDateString() === d.toDateString();
  const time = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
  if (sameDay) return `Today, ${time}`;
  if (yesterday) return `Yesterday, ${time}`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** Activity feed (reference `.feed`). Renders inside a card; the parent provides the frame. */
export function RecentActivitySection({ activities, limit = 6 }: RecentActivitySectionProps) {
  const recent = activities.slice(0, limit);

  return (
    <section aria-label="Recent activity">
      <CardHead
        title="Recent activity"
        hint={
          <Link href="/activity" className="font-medium text-primary hover:underline">
            View all
          </Link>
        }
      />
      {recent.length === 0 ? (
        <p className="px-4 pb-5 text-muted-foreground">
          No activity yet. Assess jobs or run automation to see it here.
        </p>
      ) : (
        <ul className="px-4 pb-3.5 pt-1">
          {recent.map((a) => (
            <li key={a.id}>
              <Link href={a.href} className="-mx-2 flex gap-3 rounded-[6px] px-2 py-2 text-[13.5px] hover:bg-background">
                <span
                  aria-hidden
                  className="mt-[7px] size-2 flex-none rounded-full bg-primary shadow-[0_0_0_3px_var(--primary-soft)]"
                />
                <span className="min-w-0">
                  <span className="block truncate text-foreground">{a.title}</span>
                  <span className="block truncate text-[12.5px] text-muted-foreground">
                    {a.description} ·{" "}
                    <time dateTime={a.timestamp} suppressHydrationWarning>
                      {when(a.timestamp)}
                    </time>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
