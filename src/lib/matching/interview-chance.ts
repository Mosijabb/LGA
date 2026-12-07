/**
 * Interview-chance estimate (deterministic, pure). Ported from Job Radar.
 *
 * The fit score says how well the profile matches the posting. The chance of
 * an interview also depends on things that are not fit: whether the job is
 * where the candidate already lives (no relocation or permit friction), how
 * fresh the ad is, and how selective that kind of hiring is (academic posts
 * have a narrow fit to one research group). This is a rough, explainable
 * estimate, not a prediction; the UI labels it as such.
 *
 *   start      fit score × 0.72
 *   location   +16 in a preferred city, +10 in a preferred country,
 *              +6 remote (when the profile accepts remote)
 *   hiring     −10 academic (postdoc, faculty, research fellow), +5 otherwise
 *   freshness  +6 posted within 3 days, −8 older than 25 days
 *   bounds     5 … 98
 */
import { cityMatchKey, foldDiacritics } from "@/lib/search/normalize";

import type { CandidateProfileInput, JobInput } from "./types";

/** Local country names in source locations -> English ("Sverige" -> "sweden"). */
const COUNTRY_ALIASES: Record<string, string> = {
  sverige: "sweden",
  se: "sweden",
  schweiz: "switzerland",
  suisse: "switzerland",
  svizzera: "switzerland",
  ch: "switzerland",
  deutschland: "germany",
  de: "germany",
  danmark: "denmark",
  dk: "denmark",
  norge: "norway",
  no: "norway",
  suomi: "finland",
  fi: "finland",
};

const ACADEMIC_ROLE = /\b(?:postdoc|post-doc|postdoctoral|professor|lecturer|faculty|research fellow|forskare|biträdande lektor|universitetslektor|tenure)\b/i;

function locationTokens(location: string): Set<string> {
  const words = foldDiacritics(location).split(/[^a-z]+/).filter(Boolean);
  return new Set(words.flatMap((w) => [w, COUNTRY_ALIASES[w] ?? w]));
}

export interface InterviewChance {
  /** 5-98, a rough estimate. */
  chance: number;
  /** The adjustments that applied, for display. */
  factors: string[];
}

export function estimateInterviewChance(score: number, profile: CandidateProfileInput, job: JobInput): InterviewChance {
  let chance = score * 0.72;
  const factors: string[] = [];

  const location = [job.location, job.country].filter(Boolean).join(", ");
  const jobCity = cityMatchKey(job.location);
  const tokens = locationTokens(location);
  const inPreferredCity = jobCity !== "" && profile.preferredLocations.some((l) => cityMatchKey(l) === jobCity);
  const inPreferredCountry = profile.preferredCountries.some((c) => tokens.has(COUNTRY_ALIASES[foldDiacritics(c)] ?? foldDiacritics(c)));
  if (inPreferredCity) {
    chance += 16;
    factors.push("In one of your preferred cities.");
  } else if (inPreferredCountry) {
    chance += 10;
    factors.push("In one of your preferred countries.");
  } else if ((job.isRemote === true || job.remoteType === "remote") && profile.remotePreference !== "onsite") {
    chance += 6;
    factors.push("Remote role.");
  }

  if (ACADEMIC_ROLE.test(job.title)) {
    chance -= 10;
    factors.push("Academic hiring is selective (fit to one research group).");
  } else {
    chance += 5;
  }

  if (job.publishedDaysAgo !== null) {
    if (job.publishedDaysAgo <= 3) {
      chance += 6;
      factors.push("Posted in the last 3 days.");
    } else if (job.publishedDaysAgo > 25) {
      chance -= 8;
      factors.push("Posted more than 25 days ago.");
    }
  }

  return { chance: Math.min(98, Math.max(5, Math.round(chance))), factors };
}
