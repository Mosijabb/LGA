import { describe, expect, it } from "vitest";

import { unscoredWindow } from "@/lib/db/score-pagination";

/**
 * GET /api/jobs?sortBy=score pages through two database-ordered runs (scored
 * jobs by score, then unscored jobs). These tests model both runs as arrays and
 * check that every (offset, limit) page assembled the way the route does it is
 * exactly the matching slice of the full, correctly ordered list.
 */
interface Job {
  id: string;
  score: number | null;
  firstSeenAt: number;
}

function makeJobs(): Job[] {
  const jobs: Job[] = [];
  // Ties on score and on firstSeenAt, plus unscored jobs mixed in by date.
  const scores = [80, null, 55, 80, 92, null, 55, 10, null, 80, 67, null, 0, 100];
  scores.forEach((score, i) => jobs.push({ id: `job_${String(i).padStart(2, "0")}`, score, firstSeenAt: (i * 7) % 5 }));
  return jobs;
}

/** The reference order: scored by score (dir), ties newest first then id; unscored last, newest first. */
function referenceOrder(jobs: Job[], dir: "asc" | "desc"): string[] {
  const byRecency = (a: Job, b: Job) => b.firstSeenAt - a.firstSeenAt || a.id.localeCompare(b.id);
  const scored = jobs
    .filter((j) => j.score !== null)
    .sort((a, b) => (dir === "asc" ? a.score! - b.score! : b.score! - a.score!) || byRecency(a, b));
  const unscored = jobs.filter((j) => j.score === null).sort(byRecency);
  return [...scored, ...unscored].map((j) => j.id);
}

/** What the route does: skip/take on the scored run, then fill from the unscored run. */
function pageLikeRoute(jobs: Job[], dir: "asc" | "desc", offset: number, limit: number): string[] {
  const ordered = referenceOrder(jobs, dir);
  const scoredRun = ordered.filter((id) => jobs.find((j) => j.id === id)!.score !== null);
  const unscoredRun = ordered.filter((id) => jobs.find((j) => j.id === id)!.score === null);

  const scoredPage = scoredRun.slice(offset, offset + limit);
  const window = unscoredWindow({ offset, limit, scoredCount: scoredRun.length, scoredOnPage: scoredPage.length });
  const unscoredPage = window ? unscoredRun.slice(window.skip, window.skip + window.take) : [];
  return [...scoredPage, ...unscoredPage];
}

describe("unscoredWindow", () => {
  it("returns null when the scored run fills the page", () => {
    expect(unscoredWindow({ offset: 0, limit: 10, scoredCount: 30, scoredOnPage: 10 })).toBeNull();
  });

  it("fills the rest of the page that straddles the boundary from the start of the unscored run", () => {
    expect(unscoredWindow({ offset: 20, limit: 10, scoredCount: 25, scoredOnPage: 5 })).toEqual({ skip: 0, take: 5 });
  });

  it("skips into the unscored run on pages past the last scored job", () => {
    expect(unscoredWindow({ offset: 40, limit: 10, scoredCount: 25, scoredOnPage: 0 })).toEqual({ skip: 15, take: 10 });
  });

  it("handles a workspace with no scored jobs", () => {
    expect(unscoredWindow({ offset: 0, limit: 50, scoredCount: 0, scoredOnPage: 0 })).toEqual({ skip: 0, take: 50 });
  });

  it.each(["asc", "desc"] as const)("every page equals the slice of the full order (%s)", (dir) => {
    const jobs = makeJobs();
    const full = referenceOrder(jobs, dir);
    for (const limit of [1, 2, 3, 5, 9, 14, 20]) {
      const seen: string[] = [];
      for (let offset = 0; offset < full.length + limit; offset += limit) {
        const page = pageLikeRoute(jobs, dir, offset, limit);
        expect(page).toEqual(full.slice(offset, offset + limit));
        seen.push(...page);
      }
      // Paging covers every job exactly once, with unscored jobs last.
      expect(seen).toEqual(full);
    }
  });

  it("puts unscored jobs last in both directions", () => {
    const jobs = makeJobs();
    for (const dir of ["asc", "desc"] as const) {
      const order = referenceOrder(jobs, dir);
      const firstUnscored = order.findIndex((id) => jobs.find((j) => j.id === id)!.score === null);
      expect(order.slice(firstUnscored).every((id) => jobs.find((j) => j.id === id)!.score === null)).toBe(true);
    }
  });
});
