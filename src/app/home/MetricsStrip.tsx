import Link from "next/link";

import { Card } from "@/components/ui/card";

export interface Kpi {
  label: string;
  value: number | string;
  detail: React.ReactNode;
  href?: string;
}

/** Four KPI cards (reference `.kpis`). */
export function MetricsStrip({ items }: { items: Kpi[] }) {
  return (
    <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((k) => {
        const body = (
          <>
            <span className="text-[13px] font-medium text-muted-foreground">{k.label}</span>
            <span className="text-[28px] font-[650] leading-[1.2] tracking-[-0.03em] tabular-nums text-foreground">
              {k.value}
            </span>
            <span className="text-[12.5px] text-muted-foreground">{k.detail}</span>
          </>
        );
        return (
          <Card key={k.label} className="flex flex-col gap-0.5 px-4 pb-3 pt-4">
            {k.href ? (
              <Link href={k.href} className="-m-1 flex flex-col gap-0.5 rounded-[8px] p-1">
                {body}
              </Link>
            ) : (
              body
            )}
          </Card>
        );
      })}
    </div>
  );
}
