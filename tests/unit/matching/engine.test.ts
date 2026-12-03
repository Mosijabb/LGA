import { describe, expect, it } from "vitest";

import {
  DEFAULT_WEIGHTS,
  applySemanticDelta,
  bandForScore,
  extractKeywords,
  normalizeSkill,
  scoreMatch,
  skillMatches,
  type CandidateProfileInput,
  type JobInput,
} from "@/lib/matching/engine";

const baseProfile: CandidateProfileInput = {
  skills: ["polymer synthesis", "rheology", "gpc", "python", "lab automation"],
  jobTitles: ["Research Scientist"],
  yearsExperience: 6,
  degreeLevel: "PhD Materials Science",
  fieldsOfStudy: ["materials science"],
  researchTopics: ["polymer nanocomposites", "rheology"],
  seniority: "senior",
  preferredLocations: ["barcelona"],
  preferredCountries: ["spain"],
  remotePreference: "remote",
  desiredSalaryMin: 40000,
  desiredSalaryMax: 60000,
  currency: "EUR",
  employmentTypes: ["FULL_TIME"],
  minYearsExperience: 3,
};

const strongJob: JobInput = {
  title: "Senior Polymer Scientist",
  company: "Acme",
  description: "Develop polymer nanocomposites and rheology models.",
  requirements: ["PhD", "polymer synthesis", "rheology", "python"],
  responsibilities: ["Lead research"],
  skills: ["polymer synthesis", "rheology", "python", "gpc"],
  location: "Barcelona, Spain",
  country: "Spain",
  isRemote: true,
  remoteType: "remote",
  employmentType: "FULL_TIME",
  seniority: "senior",
  industry: "materials",
  salaryMin: 45000,
  salaryMax: 65000,
  currency: "EUR",
  salaryPeriod: "year",
  visaSponsorship: true,
  publishedDaysAgo: 5,
  keywords: ["polymer", "research"],
};

const poorJob: JobInput = {
  ...strongJob,
  title: "Junior Barista",
  company: "Cafe",
  description: "Make coffee and serve customers.",
  requirements: ["customer service", "food safety"],
  responsibilities: ["serve customers"],
  skills: ["customer service", "food safety"],
  location: "Tokyo",
  country: "Japan",
  isRemote: false,
  remoteType: "onsite",
  employmentType: "PART_TIME",
  seniority: "junior",
  industry: "hospitality",
  salaryMin: 20000,
  salaryMax: 30000,
  currency: "JPY",
  salaryPeriod: "year",
  visaSponsorship: false,
  publishedDaysAgo: 100,
  keywords: [],
};

describe("normalizeSkill / skillMatches", () => {
  it("normalizes case and spacing", () => {
    expect(normalizeSkill("  Polymer   Synthesis ")).toBe("polymer synthesis");
  });

  it("matches exact skills", () => {
    expect(skillMatches("Python", "python")).toBe(true);
  });
});

describe("extractKeywords", () => {
  it("drops stopwords and duplicates", () => {
    const kws = extractKeywords("the AND polymer polymer synthesis for research");
    expect(kws).toContain("polymer");
    expect(kws).not.toContain("the");
    expect(kws.filter((k) => k === "polymer")).toHaveLength(1);
  });
});

describe("scoreMatch", () => {
  it("gives a strong, explainable score to a close match", () => {
    const result = scoreMatch(baseProfile, strongJob, DEFAULT_WEIGHTS);
    expect(result.score).toBeGreaterThanOrEqual(70);
    expect(["STRONG", "GOOD"]).toContain(result.band);
    expect(result.reasons.length).toBeGreaterThan(0);
    expect(result.dimensions.length).toBe(8);
    const sum = Object.values(result.weights).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1, 5);
  });

  it("does not give a good score to an unrelated role", () => {
    const result = scoreMatch(baseProfile, poorJob, DEFAULT_WEIGHTS);
    expect(result.score).toBeLessThan(60);
    expect(["POOR", "POSSIBLE"]).toContain(result.band);
    expect(result.concerns.length).toBeGreaterThan(0);
  });

  it("is deterministic", () => {
    const a = scoreMatch(baseProfile, strongJob, DEFAULT_WEIGHTS);
    const b = scoreMatch(baseProfile, strongJob, DEFAULT_WEIGHTS);
    expect(a).toEqual(b);
  });

  it("records matched skills", () => {
    const result = scoreMatch(baseProfile, strongJob, DEFAULT_WEIGHTS);
    expect(result.matched.length).toBeGreaterThan(0);
  });

  it("handles a job with no skills listed without crashing", () => {
    const job: JobInput = { ...strongJob, skills: [] };
    const result = scoreMatch(baseProfile, job, DEFAULT_WEIGHTS);
    expect(Number.isFinite(result.score)).toBe(true);
  });
});

describe("bandForScore", () => {
  it("maps scores to bands", () => {
    expect(bandForScore(90)).toBe("STRONG");
    expect(bandForScore(70)).toBe("GOOD");
    expect(bandForScore(50)).toBe("POSSIBLE");
    expect(bandForScore(10)).toBe("POOR");
  });
});

describe("applySemanticDelta", () => {
  it("is bounded", () => {
    const base = scoreMatch(baseProfile, strongJob, DEFAULT_WEIGHTS);
    const boosted = applySemanticDelta(base, 100);
    expect(boosted.score).toBeLessThanOrEqual(100);
    expect(boosted.semanticDelta).toBe(8);
    const lowered = applySemanticDelta(base, -100);
    expect(lowered.score).toBeGreaterThanOrEqual(0);
    expect(lowered.semanticDelta).toBe(-8);
  });
});