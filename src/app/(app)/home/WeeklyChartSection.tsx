import { HomeCard } from "./home-card";

/** Bar chart of applications submitted per week (reference "Applications per week"). */
export function WeeklyChartSection({ weekly, labels }: { weekly: number[]; labels: string[] }) {
  const W = 520;
  const H = 150;
  const n = Math.max(weekly.length, 1);
  const bw = 34;
  const gap = n > 1 ? (W - bw * n) / (n - 1) : 0;
  const max = Math.max(...weekly, 3);
  const total = weekly.reduce((s, v) => s + v, 0);

  return (
    <HomeCard title="Applications per week" hint={`Last ${n} weeks · ${total} total`}>
      <div className="px-4 pb-3.5">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`Applications per week over the last ${n} weeks. ${weekly
            .map((v, i) => `Week of ${labels[i] ?? i + 1}: ${v}`)
            .join("; ")}`}
          className="block h-[150px] w-full"
        >
          {[0, 1, 2, 3].map((i) => (
            <line key={i} x1="0" x2={W} y1={20 + i * 30} y2={20 + i * 30} className="stroke-line-soft" />
          ))}
          {weekly.map((v, i) => {
            const h = (v / max) * 90;
            const x = i * (bw + gap);
            const y = 110 - h;
            const current = i === n - 1;
            return (
              <g key={i}>
                <rect
                  x={x}
                  y={y}
                  width={bw}
                  height={Math.max(h, 2)}
                  rx="5"
                  className={current ? "fill-primary" : "fill-primary-line"}
                />
                <text x={x + bw / 2} y={y - 6} textAnchor="middle" fontSize="12" fontWeight="600" className="fill-text-2">
                  {v}
                </text>
                <text x={x + bw / 2} y="134" textAnchor="middle" fontSize="11.5" className="fill-muted-foreground">
                  {labels[i] ?? `W${i + 1}`}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </HomeCard>
  );
}
