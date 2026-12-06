import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Reference `.card` with a `.card-h` heading row (title left, hint right). */
export function HomeCard({
  title,
  hint,
  children,
  className,
}: {
  title: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHead title={title} hint={hint} />
      {children}
    </Card>
  );
}

export function CardHead({ title, hint, className }: { title: string; hint?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2 px-4 pb-3 pt-3.5", className)}>
      <h2 className="text-[14px] font-[620] tracking-[-0.005em] text-foreground">{title}</h2>
      {hint ? <span className="ml-auto text-[12.5px] text-muted-foreground">{hint}</span> : null}
    </div>
  );
}

/** Row style shared by the Home lists (reference `.list .it`). */
export const listRow =
  "flex w-full items-center gap-3 border-t border-line-soft px-4 py-2.5 text-left transition-colors hover:bg-background";

/** "Today", "Tomorrow", "In 5 days", "Overdue". */
export function relativeDays(target: Date, now: Date): string {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const day = new Date(target);
  day.setHours(0, 0, 0, 0);
  const n = Math.round((day.getTime() - start.getTime()) / 86_400_000);
  if (n < 0) return "Overdue";
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  return `In ${n} days`;
}

export function daysUntil(target: Date, now: Date): number {
  return Math.ceil((target.getTime() - now.getTime()) / 86_400_000);
}
