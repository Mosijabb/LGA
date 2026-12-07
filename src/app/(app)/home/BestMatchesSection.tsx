import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { FitMeter } from "@/components/ui/fit-meter";
import { CompanyLogo } from "@/features/applications/company-logo";

import { HomeCard, daysUntil, listRow, relativeDays } from "./home-card";

interface BestMatch {
  id: string;
  score: number;
  job: { id: string; title: string; company: string; location: string | null };
}

/** Highest-scoring jobs that have no application yet (reference "Best matches to review"). */
export function BestMatchesSection({ matches }: { matches: BestMatch[] }) {
  return (
    <HomeCard title="Best matches to review" hint="Sorted by fit score">
      {matches.length === 0 ? (
        <p className="border-t border-line-soft px-4 py-8 text-center text-muted-foreground">
          No unreviewed matches. Assess jobs in{" "}
          <Link href="/jobs" className="font-medium text-primary hover:underline">
            Jobs
          </Link>{" "}
          to see them here.
        </p>
      ) : (
        <div>
          {matches.map((m) => (
            <Link key={m.id} href={`/jobs?job=${m.job.id}`} className={listRow}>
              <CompanyLogo name={m.job.company} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-[560] text-foreground">{m.job.title}</div>
                <div className="truncate text-[12.5px] text-muted-foreground">
                  {m.job.company}
                  {m.job.location ? `, ${m.job.location}` : ""}
                </div>
              </div>
              <FitMeter score={m.score} className="min-w-[70px]" />
            </Link>
          ))}
        </div>
      )}
    </HomeCard>
  );
}

interface Deadline {
  id: string;
  kind: string;
  dueAt: Date;
  application: { id: string; job: { title: string; company: string } };
}

function kindLabel(kind: string): string {
  const s = kind.toLowerCase().replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Open follow-ups due in the window (reference "Deadlines"). */
export function DeadlinesSection({ deadlines, now, windowDays }: { deadlines: Deadline[]; now: Date; windowDays: number }) {
  return (
    <HomeCard title="Deadlines" hint={`Next ${windowDays} days`}>
      {deadlines.length === 0 ? (
        <p className="border-t border-line-soft px-4 py-8 text-center text-muted-foreground">
          Nothing due in the next {windowDays} days.
        </p>
      ) : (
        <div>
          {deadlines.map((d) => {
            const urgent = daysUntil(d.dueAt, now) <= 3;
            return (
              <Link key={d.id} href={`/applications/${d.application.id}`} className={listRow}>
                <CompanyLogo name={d.application.job.company} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-[560] text-foreground">{d.application.job.company}</div>
                  <div className="truncate text-[12.5px] text-muted-foreground">
                    {kindLabel(d.kind)}: {d.application.job.title}
                  </div>
                </div>
                <Badge variant={urgent ? "danger" : "neutral"} title={d.dueAt.toLocaleDateString()}>
                  {relativeDays(d.dueAt, now)}
                </Badge>
              </Link>
            );
          })}
        </div>
      )}
    </HomeCard>
  );
}
