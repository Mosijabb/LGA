import { cn } from "@/lib/utils";

/**
 * Compact fit-score display: the score plus a short bar coloured by tone.
 *
 * Tone thresholds mirror the reference design: 85+ is a strong fit, 70+ a good
 * fit, anything lower is a partial fit. Colours use semantic tokens only, so the
 * meter follows light and dark themes.
 *
 * @example
 * ```tsx
 * <FitMeter score={92} />
 * <FitMeter score={null} />
 * ```
 */
const TONE_TEXT = {
  success: "text-success",
  primary: "text-primary",
  warning: "text-warning",
} as const;

const TONE_BAR = {
  success: "bg-success",
  primary: "bg-primary",
  warning: "bg-warning",
} as const;

export function fitTone(score: number): keyof typeof TONE_TEXT {
  if (score >= 85) return "success";
  if (score >= 70) return "primary";
  return "warning";
}

export interface FitMeterProps {
  /** Fit score from 0 to 100, or null when the role has not been assessed. */
  score: number | null;
  className?: string;
}

export function FitMeter({ score, className }: FitMeterProps) {
  if (score === null) {
    return <span className={cn("text-xs text-muted-foreground", className)}>Not assessed</span>;
  }
  const tone = fitTone(score);
  const width = Math.min(100, Math.max(0, score));
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 text-sm font-semibold tabular-nums",
        TONE_TEXT[tone],
        className
      )}
      aria-label={`Fit ${score}`}
    >
      <span>{score}</span>
      <span aria-hidden className="h-1.5 w-9 overflow-hidden rounded-full bg-surface-secondary">
        <span className={cn("block h-full rounded-full", TONE_BAR[tone])} style={{ width: `${width}%` }} />
      </span>
    </span>
  );
}

FitMeter.displayName = "FitMeter";
