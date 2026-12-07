/**
 * Job Preferences (Settings → Job preferences) as discovery and matching apply
 * them. Pure and dependency-free so the rules are unit-tested and shared by the
 * discovery run, the batch matcher and single-job assessment.
 *
 * - Excluded companies: a job whose company name contains the excluded name as a
 *   whole word or phrase ("Meta" excludes "Meta Platforms", not "Metal Works").
 * - Excluded keywords: a job whose title contains the keyword as a whole word
 *   ("senior" excludes "Senior Chemist", not "Seniority Analyst"). Titles only:
 *   descriptions mention words like "senior" or "manager" in passing.
 * - Salary: the saved range replaces the Master CV's salary expectation in the
 *   fit score, and a posting that pays below the saved minimum gets a concern.
 *
 * Discovery skips excluded jobs, and automatic preparation never prepares one.
 * A job that was already in the workspace before an exclusion was added keeps
 * its score but carries an "Excluded by your job preferences" concern.
 */
import type { CandidateProfileInput, JobInput, MatchResult } from "./types";

export interface SearchPreferences {
  excludedCompanies: string[];
  excludedKeywords: string[];
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string | null;
}

export const EMPTY_SEARCH_PREFERENCES: SearchPreferences = {
  excludedCompanies: [],
  excludedKeywords: [],
  salaryMin: null,
  salaryMax: null,
  currency: null,
};

export interface Exclusion {
  kind: "company" | "keyword";
  /** The saved exclusion that matched, as the user typed it. */
  value: string;
}

/** Lowercase, strip accents and collapse whitespace so "Société" matches "societe". */
function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** True when `phrase` occurs in `text` as whole words (letters/digits are word characters). */
export function containsWholePhrase(text: string, phrase: string): boolean {
  const needle = normalize(phrase);
  if (!needle) return false;
  const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(needle)}($|[^\\p{L}\\p{N}])`, "u");
  return pattern.test(normalize(text));
}

/** The first saved exclusion that applies to the job, or null. */
export function findExclusion(
  job: { title: string; company: string },
  preferences: Pick<SearchPreferences, "excludedCompanies" | "excludedKeywords">
): Exclusion | null {
  for (const company of preferences.excludedCompanies) {
    if (containsWholePhrase(job.company, company)) return { kind: "company", value: company };
  }
  for (const keyword of preferences.excludedKeywords) {
    if (containsWholePhrase(job.title, keyword)) return { kind: "keyword", value: keyword };
  }
  return null;
}

/** A user-facing sentence for an exclusion (stored as a fit concern). */
export function exclusionConcern(exclusion: Exclusion): string {
  return exclusion.kind === "company"
    ? `Excluded by your job preferences: the company matches "${exclusion.value}".`
    : `Excluded by your job preferences: the title contains "${exclusion.value}".`;
}

function positiveOrNull(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * The matching profile with the saved salary range applied. The Job Preferences
 * range wins over the Master CV's; with no saved range the profile is unchanged.
 */
export function applySalaryPreferences(
  profile: CandidateProfileInput,
  preferences: SearchPreferences
): CandidateProfileInput {
  const min = positiveOrNull(preferences.salaryMin);
  const max = positiveOrNull(preferences.salaryMax);
  if (min === null && max === null) return profile;
  return {
    ...profile,
    desiredSalaryMin: min,
    desiredSalaryMax: max,
    currency: preferences.currency?.trim().toUpperCase() || profile.currency,
  };
}

/** Concerns the saved preferences add to a fit result (exclusion first). */
export function preferenceConcerns(
  job: Pick<JobInput, "title" | "company" | "salaryMin" | "salaryMax" | "currency">,
  preferences: SearchPreferences
): string[] {
  const concerns: string[] = [];
  const exclusion = findExclusion(job, preferences);
  if (exclusion) concerns.push(exclusionConcern(exclusion));

  const wantMin = positiveOrNull(preferences.salaryMin);
  const top = job.salaryMax ?? job.salaryMin;
  const currency = preferences.currency?.trim().toUpperCase() || null;
  const sameCurrency = !currency || !job.currency || job.currency.toUpperCase() === currency;
  if (wantMin !== null && top !== null && sameCurrency && top < wantMin) {
    concerns.push(
      `The posted salary (up to ${top.toLocaleString("en-US")}${job.currency ? ` ${job.currency}` : ""}) is below your minimum of ${wantMin.toLocaleString("en-US")}${currency ? ` ${currency}` : ""}.`
    );
  }
  return concerns;
}

/** The result with the preference concerns added in front, without duplicates. */
export function withPreferenceConcerns(
  result: MatchResult,
  job: Pick<JobInput, "title" | "company" | "salaryMin" | "salaryMax" | "currency">,
  preferences: SearchPreferences
): MatchResult {
  const extra = preferenceConcerns(job, preferences).filter((c) => !result.concerns.includes(c));
  if (extra.length === 0) return result;
  return { ...result, concerns: [...extra, ...result.concerns] };
}

/** Map a stored WorkspaceSettings row (Decimal salaries) to SearchPreferences. */
export function toSearchPreferences(
  settings: {
    excludedCompanies?: string[] | null;
    excludedKeywords?: string[] | null;
    salaryMin?: { toString(): string } | number | null;
    salaryMax?: { toString(): string } | number | null;
    currency?: string | null;
  } | null
): SearchPreferences {
  if (!settings) return EMPTY_SEARCH_PREFERENCES;
  const num = (v: { toString(): string } | number | null | undefined): number | null => {
    if (v === null || v === undefined) return null;
    const n = Number(v.toString());
    return Number.isFinite(n) ? n : null;
  };
  return {
    excludedCompanies: (settings.excludedCompanies ?? []).filter((v) => v.trim().length > 0),
    excludedKeywords: (settings.excludedKeywords ?? []).filter((v) => v.trim().length > 0),
    salaryMin: num(settings.salaryMin),
    salaryMax: num(settings.salaryMax),
    currency: settings.currency ?? null,
  };
}
