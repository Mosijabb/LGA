// ---------------------------------------------------------------------------
// Fit-threshold rule (pure)
// ---------------------------------------------------------------------------
// Single definition of "qualifies for document preparation". Used by discovery and
// by the prepare route so the two can never disagree. A non-finite score never
// qualifies.
/** True when `score` is a finite number at or above the workspace's minimum. */
export function meetsFitThreshold(score: number, minFitScore: number): boolean {
  return Number.isFinite(score) && score >= minFitScore;
}
