/**
 * Deterministic job-matching engine.
 *
 # Design
 * - Every dimension is scored independently with an inspectable rule set.
 * - Weights are configurable (see `DEFAULT_WEIGHTS` / `MatchingWeights`) and are
 *   stored with the result, so a score is reproducible against its inputs.
 * - The final score is a weighted sum of dimension scores. It is a *fit estimate*
 *   computed from the profile and the posting, not a prediction of success.
 * - No AI is required for the baseline. An optional semantic pass may add a
 *   small, bounded delta (see `applySemanticDelta`) which is persisted separately
 *   so the deterministic score can always be reproduced.
 *
 # Scoring dimensions (default weights sum to 1)
 *  skills (0.30)          overlap between profile skills and job skills
 *  experience (0.20)      years of experience vs seniority expectations
 *  education (0.12)       degree level vs field relevance
 *  research (0.10)        research topics vs job/research signals
 *  seniority (0.08)       level match
 *  location (0.10)        location/country/remote fit
 *  employment (0.05)      employment type fit
 *  salary (0.05)          salary-range compatibility when known
 *
 # Hard requirements (gates.ts)
 * After weighting, unmet hard requirements cap or lower the score: a required
 * language the profile lacks at a professional level, a software-engineering
 * role for a non-software profile, "PhD required" without a PhD, and an
 * entry-level role for a very experienced profile. Each is listed as a concern.
 *
 # Interview chance (interview-chance.ts)
 * A separate 5-98 estimate stored in `breakdown.interviewChance`; it is not a
 * fit criterion and does not change the score.
 */
import { applyGates, evaluateGates } from "./gates";
import { estimateInterviewChance } from "./interview-chance";
import {
  INTERVIEW_CHANCE_KEY,
  type CandidateProfileInput,
  type DimensionResult,
  type GateFinding,
  type JobInput,
  type MatchResult,
  type SeniorityNorm,
} from "./types";

export interface MatchingWeights {
  skills: number;
  experience: number;
  education: number;
  research: number;
  seniority: number;
  location: number;
  employment: number;
  salary: number;
}

export const DEFAULT_WEIGHTS: MatchingWeights = {
  skills: 0.3,
  experience: 0.2,
  education: 0.12,
  research: 0.1,
  seniority: 0.08,
  location: 0.1,
  employment: 0.05,
  salary: 0.05,
};

export const BAND_THRESHOLDS = {
  strong: 75,
  good: 60,
  possible: 40,
  poor: 0,
} as const;

export function bandForScore(score: number): MatchResult["band"] {
  if (score >= BAND_THRESHOLDS.strong) return "STRONG";
  if (score >= BAND_THRESHOLDS.good) return "GOOD";
  if (score >= BAND_THRESHOLDS.possible) return "POSSIBLE";
  return "POOR";
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Normalize a skill string for comparison: lowercase, trim, collapse spaces. */
export function normalizeSkill(skill: string): string {
  return skill
    .toLowerCase()
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[#_]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const STOP = new Set(["and", "or", "the", "a", "an", "of", "for", "to", "in", "on", "with", "is", "are"]);

/** Extract a compact keyword set from a string (lowercased, stopwords removed). */
export function extractKeywords(text: string, limit = 60): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9+#.\- ]+/g, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 1 && !STOP.has(w) && !/^\d+$/.test(w));
  const unique = Array.from(new Set(words));
  return unique.slice(0, limit);
}

/** Does a job skill appear in a candidate skill list (exact or prefix/hyphen tolerant)? */
export function skillMatches(candidate: string, required: string): boolean {
  const c = normalizeSkill(candidate);
  const r = normalizeSkill(required);
  if (!r) return false;
  if (c === r) return true;
  // Allow plural/gerund-ish equivalence and prefix matching for long skills.
  if (c.startsWith(r) || r.startsWith(c)) {
    return Math.min(c.length, r.length) >= 4;
  }
  return false;
}

/**
 * Skills dimension: fraction of the job's key skills that the candidate has.
 * Uses the job's explicit skills when available, otherwise extracts keywords.
 */
function scoreSkills(profile: CandidateProfileInput, job: JobInput): DimensionResult {
  const candidateSkills = profile.skills.map(normalizeSkill).filter(Boolean);
  const required = job.skills.length > 0 ? job.skills : extractKeywords(`${job.title} ${job.description}`);

  const matched: string[] = [];
  const missing: string[] = [];
  for (const req of required) {
    const hit = candidateSkills.some((c) => skillMatches(c, req));
    if (hit) matched.push(req);
    else missing.push(req);
  }

  // If the posting listed no skills, use keyword overlap on the description.
  let raw: number;
  if (required.length === 0) {
    raw = 0.5; // Neutral: no signal rather than a penalty.
  } else {
    raw = matched.length / required.length;
  }

  const evidence = [
    matched.length > 0 ? `Matching skills: ${matched.slice(0, 8).join(", ")}${matched.length > 8 ? "…" : ""}` : "No explicit skill overlap found.",
    missing.length > 0 ? `Not evidenced: ${missing.slice(0, 8).join(", ")}${missing.length > 8 ? "…" : ""}` : "All listed skills are evidenced.",
  ];

  return {
    key: "skills",
    label: "Skills match",
    score: round2(raw),
    weight: 0, // set by caller
    contribution: 0,
    evidence,
  };
}

/** Experience dimension: years available vs the seniority implied by the job. */
function scoreExperience(profile: CandidateProfileInput, job: JobInput): DimensionResult {
  const evidence: string[] = [];
  let raw = 0.5;

  const years = profile.yearsExperience;
  if (years === null) {
    raw = 0.5;
    evidence.push("Experience duration is not stated in the profile.");
  } else {
    // Seniority gives a rough expectation of years.
    const expectedBySeniority: Partial<Record<SeniorityNorm, [number, number]>> = {
      intern: [0, 1],
      junior: [0, 3],
      mid: [2, 6],
      senior: [5, 12],
      lead: [7, 15],
      principal: [8, 20],
      head: [10, 25],
    };
    const expected = job.seniority ? expectedBySeniority[job.seniority] : undefined;
    if (expected) {
      const [min, max] = expected;
      if (years >= min && years <= max) {
        raw = 1;
        evidence.push(`${years} years of experience fits the ${job.seniority ?? "role"} expectation (${min}–${max}+).`);
      } else if (years < min) {
        raw = clamp01(0.35 + (years / Math.max(min, 1)) * 0.4);
        evidence.push(`${years} years is below the typical ${min}+ years for this level.`);
      } else {
        raw = 0.95;
        evidence.push(`${years} years exceeds the typical range; strong experience depth.`);
      }
    } else {
      raw = clamp01(0.5 + Math.min(years, 10) * 0.03);
      evidence.push(`${years} years of experience; level expectation not specified.`);
    }
  }

  // Hard cap if the profile claims experience but the job is entry-level? No penalty:
  // over-experience is not a negative for a deterministic fit.
  return { key: "experience", label: "Experience", score: round2(raw), weight: 0, contribution: 0, evidence };
}

/** Education dimension: degree level and field relevance. */
function scoreEducation(profile: CandidateProfileInput, job: JobInput): DimensionResult {
  const evidence: string[] = [];
  const levelScore = degreeLevelScore(profile.degreeLevel);
  const fieldKeywords = extractKeywords(`${job.title} ${job.description} ${job.requirements.join(" ")}`, 40);
  const profileFields = profile.fieldsOfStudy.map(normalizeSkill);
  const profileTopics = profile.researchTopics.map(normalizeSkill).concat(profileFields);
  let fieldHits = 0;
  for (const kw of fieldKeywords.slice(0, 20)) {
    if (profileTopics.some((t) => skillMatches(t, kw) || kw.includes(t) || t.includes(kw))) {
      fieldHits += 1;
    }
  }
  const fieldScore = fieldKeywords.length === 0 ? 0.5 : fieldHits / Math.min(fieldKeywords.length, 20);

  const raw = round2(clamp01(levelScore * 0.6 + fieldScore * 0.4));
  if (profile.degreeLevel) {
    evidence.push(`Highest education: ${profile.degreeLevel}.`);
  } else {
    evidence.push("No education level recorded in the profile.");
  }
  evidence.push(
    fieldHits > 0
      ? `Study/research background overlaps ${fieldHits} job topic(s).`
      : "No explicit study/research overlap detected."
  );

  return { key: "education", label: "Education & field", score: raw, weight: 0, contribution: 0, evidence };
}

function degreeLevelScore(level: string | null): number {
  if (!level) return 0.3;
  const l = level.toLowerCase();
  if (bachelor(l) || l.includes("bachelor") || l.includes("b.sc") || l.includes("ba ") || l.includes("b.e")) return 0.75;
  if (l.includes("master") || l.includes("m.sc") || l.includes("msc") || l.includes("m.e") || l.includes("mphil")) return 0.9;
  if (l.includes("phd") || l.includes("doctorate") || l.includes("doctor")) return 1;
  if (l.includes("diploma") || l.includes("associate") || l.includes("vocational")) return 0.55;
  if (l.includes("secondary") || l.includes("high school")) return 0.35;
  return 0.5;
}

function bachelor(_l: string): boolean {
  return false;
}

/** Research dimension: overlap of research topics with job/research signals. */
function scoreResearch(profile: CandidateProfileInput, job: JobInput): DimensionResult {
  const evidence: string[] = [];
  if (profile.researchTopics.length === 0) {
    return {
      key: "research",
      label: "Research background",
      score: 0.5,
      weight: 0,
      contribution: 0,
      evidence: ["No research topics recorded in the profile."],
    };
  }
  const jobText = `${job.title} ${job.description} ${job.requirements.join(" ")} ${job.responsibilities.join(" ")}`;
  const jobKeywords = extractKeywords(jobText, 50);
  const profileTopics = profile.researchTopics.map(normalizeSkill);
  let hits = 0;
  for (const kw of jobKeywords.slice(0, 25)) {
    if (profileTopics.some((t) => skillMatches(t, kw) || kw.includes(t) || t.includes(kw))) {
      hits += 1;
    }
  }
  const raw = round2(jobKeywords.length === 0 ? 0.5 : 0.35 + (hits / Math.min(jobKeywords.length, 25)) * 0.65);
  evidence.push(
    hits > 0
      ? `Research background overlaps ${hits} job topic(s).`
      : "No direct research-topic overlap; research is secondary for this role."
  );
  return { key: "research", label: "Research background", score: raw, weight: 0, contribution: 0, evidence };
}

/** Seniority dimension: level compatibility. */
function scoreSeniority(profile: CandidateProfileInput, job: JobInput): DimensionResult {
  const evidence: string[] = [];
  if (!job.seniority || job.seniority === "unknown") {
    return {
      key: "seniority",
      label: "Seniority",
      score: 0.6,
      weight: 0,
      contribution: 0,
      evidence: ["Job seniority not specified; neutral score applied."],
    };
  }
  const order: SeniorityNorm[] = ["intern", "junior", "mid", "senior", "lead", "principal", "head"];
  const p = order.indexOf(profile.seniority);
  const j = order.indexOf(job.seniority);
  if (p === -1 || j === -1) {
    return {
      key: "seniority",
      label: "Seniority",
      score: 0.6,
      weight: 0,
      contribution: 0,
      evidence: ["Seniority could not be compared; neutral score applied."],
    };
  }
  const diff = Math.abs(p - j);
  const raw = diff === 0 ? 1 : diff === 1 ? 0.7 : diff === 2 ? 0.45 : 0.2;
  evidence.push(
    `Profile is ${profile.seniority}; role is ${job.seniority} (${diff === 0 ? "matched" : `${diff} level(s) apart`}).`
  );
  return { key: "seniority", label: "Seniority", score: raw, weight: 0, contribution: 0, evidence };
}

/** Location dimension: location, country and remote fit. */
function scoreLocation(profile: CandidateProfileInput, job: JobInput): DimensionResult {
  const evidence: string[] = [];
  let score = 0.6;
  const jobRemote = job.isRemote === true || job.remoteType === "remote";
  const profileRemote = profile.remotePreference;

  if (jobRemote) {
    if (profileRemote === "onsite") {
      score = 0.15;
      evidence.push("Job is remote but the profile prefers on-site work.");
    } else {
      score = 0.95;
      evidence.push("Job is remote and compatible with the profile's location preference.");
    }
  } else if (job.remoteType === "hybrid" && profileRemote !== "onsite") {
    score = 0.85;
    evidence.push("Job is hybrid; compatible with the profile's location preference.");
  } else {
    const jobLoc = normalizeSkill(job.location ?? "");
    const jobCountry = normalizeSkill(job.country ?? "");
    const prefs = [...profile.preferredLocations, ...profile.preferredCountries].map(normalizeSkill);
    const locMatch = prefs.some(
      (p) => (jobLoc && (p.includes(jobLoc) || jobLoc.includes(p))) || (jobCountry && prefs.some((p) => p === jobCountry))
    );
    if (locMatch) {
      score = 1;
      evidence.push("Location matches a preferred location/country.");
    } else if (profile.preferredLocations.length === 0 && profile.preferredCountries.length === 0) {
      score = 0.6;
      evidence.push("No location preference set; location not scored strongly either way.");
    } else {
      score = 0.25;
      evidence.push(`Location (${job.location ?? "unknown"}) does not match a stated preference.`);
    }
  }

  return { key: "location", label: "Location & remote", score: round2(score), weight: 0, contribution: 0, evidence };
}

/** Employment type dimension. */
function scoreEmployment(profile: CandidateProfileInput, job: JobInput): DimensionResult {
  const evidence: string[] = [];
  if (!job.employmentType) {
    return {
      key: "employment",
      label: "Employment type",
      score: 0.7,
      weight: 0,
      contribution: 0,
      evidence: ["Employment type not specified; neutral score applied."],
    };
  }
  const ok = profile.employmentTypes.length === 0 || profile.employmentTypes.includes(job.employmentType);
  const raw = ok ? 1 : 0.1;
  evidence.push(
    ok
      ? `Employment type (${job.employmentType}) is acceptable.`
      : `Employment type (${job.employmentType}) is not in the profile's accepted types.`
  );
  return { key: "employment", label: "Employment type", score: raw, weight: 0, contribution: 0, evidence };
}

/** Salary dimension: compatibility when the posting and profile both have ranges. */
function scoreSalary(profile: CandidateProfileInput, job: JobInput): DimensionResult {
  const evidence: string[] = [];
  if (job.salaryMin === null && job.salaryMax === null) {
    return {
      key: "salary",
      label: "Salary",
      score: 0.6,
      weight: 0,
      contribution: 0,
      evidence: ["No salary information on the posting; neutral score applied."],
    };
  }
  if (profile.desiredSalaryMin === null && profile.desiredSalaryMax === null) {
    return {
      key: "salary",
      label: "Salary",
      score: 0.6,
      weight: 0,
      contribution: 0,
      evidence: ["No salary expectation in the profile; neutral score applied."],
    };
  }
  const jobMid = job.salaryMin !== null && job.salaryMax !== null ? (job.salaryMin + job.salaryMax) / 2 : job.salaryMin ?? job.salaryMax ?? 0;
  const candMin = profile.desiredSalaryMin ?? profile.desiredSalaryMax ?? jobMid;
  const candMax = profile.desiredSalaryMax ?? profile.desiredSalaryMin ?? jobMid;

  // Different currency/period is not normalized here; treat as unknown rather than guess.
  if (job.currency && profile.currency && job.currency !== profile.currency) {
    return {
      key: "salary",
      label: "Salary",
      score: 0.6,
      weight: 0,
      contribution: 0,
      evidence: ["Salary currencies differ; not compared automatically."],
    };
  }

  const overlaps = !(jobMid < candMin || jobMid > candMax);
  const raw = overlaps ? 1 : 0.3;
  evidence.push(
    overlaps
      ? "Posting salary overlaps the profile's expectation."
      : "Posting salary does not overlap the profile's stated expectation."
  );
  return { key: "salary", label: "Salary", score: raw, weight: 0, contribution: 0, evidence };
}

/**
 * Score a job against a profile using the supplied weights (defaults applied).
 * Returns a fully transparent `MatchResult`.
 */
export function scoreMatch(
  profile: CandidateProfileInput,
  job: JobInput,
  weights: MatchingWeights = DEFAULT_WEIGHTS
): MatchResult {
  const weightSum = Math.max(
    1e-9,
    weights.skills +
      weights.experience +
      weights.education +
      weights.research +
      weights.seniority +
      weights.location +
      weights.employment +
      weights.salary
  );
  const normalizedWeights: MatchingWeights = {
    skills: weights.skills / weightSum,
    experience: weights.experience / weightSum,
    education: weights.education / weightSum,
    research: weights.research / weightSum,
    seniority: weights.seniority / weightSum,
    location: weights.location / weightSum,
    employment: weights.employment / weightSum,
    salary: weights.salary / weightSum,
  };

  const rawDims = [
    scoreSkills(profile, job),
    scoreExperience(profile, job),
    scoreEducation(profile, job),
    scoreResearch(profile, job),
    scoreSeniority(profile, job),
    scoreLocation(profile, job),
    scoreEmployment(profile, job),
    scoreSalary(profile, job),
  ] as DimensionResult[];

  const dimensions = rawDims.map((d) => {
    const w = normalizedWeights[d.key as keyof MatchingWeights] ?? 0;
    return {
      ...d,
      weight: round2(w),
      contribution: round2(d.score * w),
    };
  });

  const score01 = dimensions.reduce((acc, d) => acc + d.contribution, 0);
  const weightedScore = Math.round(clamp01(score01) * 100);
  const gates = evaluateGates(profile, job);
  const score = applyGates(weightedScore, gates);

  const breakdown: Record<string, number> = {};
  for (const d of dimensions) {
    breakdown[d.key] = Math.round(d.score * 100);
  }
  breakdown[INTERVIEW_CHANCE_KEY] = estimateInterviewChance(score, profile, job).chance;

  const reasons = buildReasons(dimensions, score, profile, job, gates);
  const missing = dedupe(
    dimensions.flatMap((d) => (d.key === "skills" ? d.evidence.filter((e) => /Not evidenced/.test(e)).map(extractAfterColon) : []))
  );

  return {
    score,
    band: bandForScore(score),
    breakdown,
    reasons,
    matched: dedupe(
      dimensions.flatMap((d) =>
        d.key === "skills" ? d.evidence.filter((e) => /Matching skills/.test(e)).flatMap(extractListItems) : []
      )
    ),
    missing,
    concerns: [...gates.map((g) => g.detail), ...buildConcerns(dimensions, profile, job)],
    dimensions,
    weights: { ...normalizedWeights },
    ...(gates.length > 0 ? { gates, ungatedScore: weightedScore } : {}),
  };
}

function extractAfterColon(evidence: string): string {
  const idx = evidence.indexOf(":");
  return idx === -1 ? evidence : evidence.slice(idx + 1).trim();
}

function extractListItems(evidence: string): string[] {
  const idx = evidence.indexOf(":");
  if (idx === -1) return [];
  return evidence
    .slice(idx + 1)
    .split(",")
    .map((s) => s.trim().replace(/[…]$/, ""))
    .filter(Boolean);
}

function dedupe(items: string[]): string[] {
  return Array.from(new Set(items.filter(Boolean)));
}

function buildReasons(
  dimensions: DimensionResult[],
  score: number,
  _profile: CandidateProfileInput,
  job: JobInput,
  gates: GateFinding[] = []
): string[] {
  const sorted = [...dimensions].sort((a, b) => b.contribution - a.contribution);
  const top = sorted.find((d) => d.score >= 0.8 && d.contribution > 0);
  const weak = sorted.filter((d) => d.score < 0.4).sort((a, b) => a.score - b.score);
  const reasons: string[] = [];
  if (gates.length > 0) {
    reasons.push(
      `A hard requirement is not met (${gates.map((g) => GATE_LABEL[g.key]).join(", ")}), so the score is lowered regardless of the skills match.`
    );
  }
  if (top) {
    reasons.push(`Strongest fit: ${top.label.toLowerCase()} (${Math.round(top.score * 100)}%).`);
  }
  if (weak.length > 0) {
    reasons.push(`Main gap: ${weak[0]?.label.toLowerCase()} is limited for this role.`);
  }
  if (score >= 75) {
    reasons.push("Overall this role closely matches the profile's experience and skills.");
  } else if (score >= 60) {
    reasons.push("Overall this is a good fit with some gaps to address.");
  } else if (score >= 40) {
    reasons.push("This is a possible fit; several areas would need development or clarification.");
  } else {
    reasons.push("This is a poor fit on the current profile; consider saving only if the role is strategic.");
  }
  if (job.visaSponsorship === false) {
    reasons.push("The posting indicates no visa sponsorship; consider work-authorisation requirements.");
  }
  return reasons;
}

const GATE_LABEL: Record<GateFinding["key"], string> = {
  language: "language",
  software: "software engineering",
  phd: "PhD",
  experience: "experience level",
};

function buildConcerns(
  dimensions: DimensionResult[],
  profile: CandidateProfileInput,
  job: JobInput
): string[] {
  const concerns: string[] = [];
  const skills = dimensions.find((d) => d.key === "skills");
  if (skills && skills.score < 0.5) {
    concerns.push("A meaningful share of the required skills is not evidenced in the profile.");
  }
  if (job.visaSponsorship === false) {
    concerns.push("No visa sponsorship indicated — verify work authorization.");
  }
  if (job.salaryMin !== null && profile.desiredSalaryMax !== null && job.salaryMin > profile.desiredSalaryMax) {
    concerns.push("Posting minimum may exceed the profile's stated salary expectation.");
  }
  if (job.isRemote === false && profile.remotePreference === "remote") {
    concerns.push("Role is not remote; confirm relocation/location feasibility.");
  }
  if (job.publishedDaysAgo !== null && job.publishedDaysAgo > 60) {
    concerns.push("Posting is older than 60 days; may no longer be active.");
  }
  if (profile.yearsExperience !== null && job.seniority && ["lead", "head", "principal"].includes(job.seniority) && profile.yearsExperience < 5) {
    concerns.push("Role is senior/lead but the profile's experience is limited.");
  }
  return concerns;
}

/**
 * Apply an optional, bounded semantic delta from an AI-assisted pass. The delta
 * is clamped and persisted separately so the deterministic score remains
 * reproducible. Default bounds are deliberately tight (±8 points).
 */
export function applySemanticDelta(base: MatchResult, delta: number, bound = 8): MatchResult {
  const clamped = Math.max(-bound, Math.min(bound, Math.round(delta)));
  // A hard-requirement cap still holds after the semantic pass.
  const caps = (base.gates ?? []).map((g) => g.cap).filter((c): c is number => c !== null);
  const score = Math.max(0, Math.min(100, ...caps, base.score + clamped));
  return {
    ...base,
    score,
    band: bandForScore(score),
    semanticDelta: clamped,
  };
}

/** Convenience: a `JobInput` from a plain record (used by connectors/tests). */
export function isInputJob(value: unknown): value is JobInput {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.title === "string" && typeof v.description === "string";
}
