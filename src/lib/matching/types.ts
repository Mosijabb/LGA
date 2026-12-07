/**
 * Types for the deterministic job-matching engine.
 *
 * The engine is deliberately *deterministic*: given the same profile and job
 * (and the same weights) it always produces the same score. AI may later adjust
 * the score by a small, bounded, logged delta, but the baseline is computed from
 * explicit, inspectable criteria so a user can always see why a number appears.
 */

/** Employment types normalized from a posting (see EmploymentType enum). */
export type EmploymentTypeNorm = "FULL_TIME" | "PART_TIME" | "CONTRACT" | "INTERNSHIP" | "APPRENTICESHIP" | "TEMPORARY" | "OTHER";

/** Work arrangement normal form. */
export type RemoteNorm = "remote" | "hybrid" | "onsite" | "unknown";

/** Seniority hints. */
export type SeniorityNorm = "intern" | "junior" | "mid" | "senior" | "lead" | "principal" | "head" | "unknown";

/** Language proficiency as the Master CV records it. */
export type LanguageProficiency = "native" | "fluent" | "conversational" | "basic";

/**
 * User profile as the matcher consumes it. Derived from the master CV; contains
 * only facts that exist (skills, experience, education, research, preferences).
 */
export interface CandidateProfileInput {
  /** Normalized skills (lowercase, trimmed, deduped). */
  skills: string[];
  /** Job titles held, in order of recency. */
  jobTitles: string[];
  /** Total years of experience derived from the profile's dates (not invented). */
  yearsExperience: number | null;
  /** Highest degree level. */
  degreeLevel: string | null;
  /** Field(s) of study. */
  fieldsOfStudy: string[];
  /** Research topics/publications (research background). */
  researchTopics: string[];
  /** Seniority derived from the profile (optional). */
  seniority: SeniorityNorm;
  /** Preferred locations (free text). */
  preferredLocations: string[];
  /** Preferred countries. */
  preferredCountries: string[];
  /** Remote preference. */
  remotePreference: "remote" | "hybrid" | "onsite" | "any";
  /** Desired salary range (annual, in a known currency) when known. */
  desiredSalaryMin: number | null;
  desiredSalaryMax: number | null;
  currency: string | null;
  /** Employment types the candidate accepts. */
  employmentTypes: EmploymentTypeNorm[];
  /** Minimum years of experience the candidate expects for a role. */
  minYearsExperience: number | null;
  /** Languages from the Master CV (hard-requirement gates). Absent = unknown. */
  languages?: Array<{ language: string; proficiency: LanguageProficiency }>;
  /** Every degree title from the Master CV (e.g. to tell whether a PhD is held). */
  degrees?: string[];
}

/** A normalized job posting as the matcher consumes it. */
export interface JobInput {
  title: string;
  company: string;
  description: string;
  requirements: string[];
  responsibilities: string[];
  skills: string[];
  location: string | null;
  country: string | null;
  isRemote: boolean | null;
  remoteType: RemoteNorm;
  employmentType: EmploymentTypeNorm | null;
  seniority: SeniorityNorm | null;
  industry: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string | null;
  salaryPeriod: string | null;
  visaSponsorship: boolean | null;
  publishedDaysAgo: number | null;
  /** Keywords the source provided (used as extra signal). */
  keywords: string[];
}

/** Per-dimension result with contribution to the final score. */
export interface DimensionResult {
  key: string;
  label: string;
  /** Raw normalized score 0-1 for this dimension. */
  score: number;
  /** Weight applied (0-1); weights sum to 1 across dimensions. */
  weight: number;
  /** Weighted contribution to the final score (0-1). */
  contribution: number;
  /** Concrete evidence strings explaining the raw score. */
  evidence: string[];
}

/**
 * A hard requirement the profile does not meet (see gates.ts). It caps the
 * score (`cap`) or lowers it by a fixed `penalty`.
 */
export interface GateFinding {
  key: "language" | "software" | "phd" | "experience";
  cap: number | null;
  penalty: number;
  /** Plain-language explanation shown as a concern. */
  detail: string;
}

/** Breakdown key that carries the interview-chance estimate (not a fit criterion). */
export const INTERVIEW_CHANCE_KEY = "interviewChance";

/** Full match result, stored and displayed. */
export interface MatchResult {
  /** Overall 0-100 integer score. */
  score: number;
  /** Strong | Good | Possible | Poor. */
  band: "STRONG" | "GOOD" | "POSSIBLE" | "POOR";
  /**
   * Dimension breakdown 0-100 per dimension, plus `interviewChance`
   * (`INTERVIEW_CHANCE_KEY`), a 5-98 estimate that is not a fit criterion.
   */
  breakdown: Record<string, number>;
  /** Human-readable reasons in priority order. */
  reasons: string[];
  /** Qualifications the profile clearly meets. */
  matched: string[];
  /** Qualifications the profile lacks. */
  missing: string[];
  /** Application concerns / risks. */
  concerns: string[];
  /** Per-dimension detail. */
  dimensions: DimensionResult[];
  /** Weights snapshot used (so the score stays explainable if weights change). */
  weights: Record<string, number>;
  /** Optional bounded delta from an AI semantic pass (0 when none). */
  semanticDelta?: number;
  /** Hard requirements not met (already applied to `score`). */
  gates?: GateFinding[];
  /** Weighted score before gates, when gates changed it. */
  ungatedScore?: number;
}
