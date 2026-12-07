// ---------------------------------------------------------------------------
// Cross-source job fingerprint (pure)
// ---------------------------------------------------------------------------
// The same posting often arrives from several sources (Platsbanken and JobTech
// Links, a company's ATS and an aggregator). Their URLs and ids differ, so the
// fingerprint keys on what does not: the company, the core of the title and
// the city. Ported from Job Radar's normalization/deduplication:
//  - company legal suffixes are ignored ("Sylvan Bond AB" = "Sylvan Bond")
//  - gender tags and a trailing "- City"/"- Remote" are dropped from titles
//  - cities fold case and diacritics, and exonyms map to one key
//    ("Göteborg", "Gothenburg", "Goteborgs kommun, Sverige" -> "goteborg")
// When company or title is missing, the canonical URL is the fingerprint.
import { createHash } from "node:crypto";

import { cityMatchKey, normalizeCompanyName, slugify, titleCore } from "./normalize";
import { canonicalJobKey } from "./pure";
import type { NormalizedJob } from "./types";

/**
 * The cross-source fingerprint stored as `JobListing.contentHash`. Two postings
 * with the same fingerprint are the same job seen from different sources.
 */
export function jobFingerprint(job: Pick<NormalizedJob, "company" | "title" | "location" | "sourceUrl">): string {
  const company = slugify(normalizeCompanyName(job.company));
  const title = titleCore(job.title, job.location);
  const basis =
    company && company !== "unknown" && title
      ? `job::${company}::${title}::${cityMatchKey(job.location)}`
      : `url::${canonicalJobKey(job)}`;
  return createHash("sha256").update(basis).digest("hex");
}
