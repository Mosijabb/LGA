import Link from "next/link";

import { APPLICATION_STATUSES } from "@/app/(app)/applications/status";

import { CardHead } from "./home-card";

const TERMINAL = new Set(["REJECTED", "WITHDRAWN", "ARCHIVED"]);
/** Stages always shown, even at zero, so the funnel keeps its shape. */
const CORE = new Set(["READY_TO_APPLY", "APPLIED", "INTERVIEW", "OFFER"]);

interface PipelineOverviewSectionProps {
  countByStatus: Map<string, number>;
  activeApplications: number;
}

/** Stage funnel (reference `.fun`). Renders inside a card; the parent provides the frame. */
export function PipelineOverviewSection({ countByStatus, activeApplications }: PipelineOverviewSectionProps) {
  const stages = APPLICATION_STATUSES.filter(
    (s) => !TERMINAL.has(s.id) && (CORE.has(s.id) || (countByStatus.get(s.id) ?? 0) > 0)
  );
  const max = Math.max(...stages.map((s) => countByStatus.get(s.id) ?? 0), 1);
  const closed = [...TERMINAL].reduce((sum, id) => sum + (countByStatus.get(id) ?? 0), 0);

  return (
    <section aria-label="Pipeline">
      <CardHead title="Pipeline" hint={`${activeApplications} active`} />
      <div className="grid gap-1 px-4 pb-4">
        {stages.map((stage) => {
          const count = countByStatus.get(stage.id) ?? 0;
          return (
            <Link
              key={stage.id}
              href={`/applications?stage=${stage.id}`}
              className="-mx-2 grid grid-cols-[132px_1fr_28px] items-center gap-2.5 rounded-sm px-2 py-1 text-[13px] transition-colors hover:bg-background"
            >
              <span className="truncate text-text-2">{stage.label}</span>
              <span className="h-2 overflow-hidden rounded-[4px] bg-sunken" aria-hidden>
                <span className="block h-full rounded-[4px] bg-primary" style={{ width: `${(count / max) * 100}%` }} />
              </span>
              <b className="text-right font-semibold tabular-nums text-foreground">{count}</b>
            </Link>
          );
        })}
        {closed > 0 ? (
          <p className="pt-1 text-[12.5px] text-muted-foreground">{closed} closed (rejected, withdrawn or archived).</p>
        ) : null}
      </div>
    </section>
  );
}
