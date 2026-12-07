// ---------------------------------------------------------------------------
// Score-ordered pagination for the Jobs list
// ---------------------------------------------------------------------------
// GET /api/jobs?sortBy=score orders jobs by fit score with unscored jobs last
// (in both directions). A job has at most one MatchAnalysis row per workspace
// (@@unique([workspaceId, jobId])), so the list is two database-ordered runs:
//
//   1. scored jobs   — MatchAnalysis ordered by score, then job.firstSeenAt desc
//   2. unscored jobs — JobListing without a MatchAnalysis, firstSeenAt desc
//
// The route fetches the scored run with skip/take directly in the database and
// uses `unscoredWindow` to work out which slice of the unscored run fills the
// rest of the page. Nothing is loaded or sorted in memory beyond one page.

export interface UnscoredWindowInput {
  /** Requested page offset over the combined (scored, then unscored) list. */
  offset: number;
  /** Requested page size. */
  limit: number;
  /** Number of scored jobs that match the filters. */
  scoredCount: number;
  /** Number of scored rows the database returned for this page (skip=offset, take=limit). */
  scoredOnPage: number;
}

/**
 * The slice of the unscored run that completes a page, or `null` when the
 * scored run already fills it.
 */
export function unscoredWindow({ offset, limit, scoredCount, scoredOnPage }: UnscoredWindowInput): { skip: number; take: number } | null {
  const take = limit - scoredOnPage;
  if (take <= 0) return null;
  return { skip: Math.max(0, offset - scoredCount), take };
}
