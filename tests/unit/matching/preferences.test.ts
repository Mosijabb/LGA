import { describe, expect, it } from "vitest";

import { scoreMatch } from "@/lib/matching/engine";
import {
  applySalaryPreferences,
  containsWholePhrase,
  exclusionConcern,
  findExclusion,
  preferenceConcerns,
  toSearchPreferences,
  withPreferenceConcerns,
  EMPTY_SEARCH_PREFERENCES,
  type SearchPreferences,
} from "@/lib/matching/preferences";
import type { CandidateProfileInput, JobInput } from "@/lib/matching/types";

const prefs = (overrides: Partial<SearchPreferences> = {}): SearchPreferences => ({
  ...EMPTY_SEARCH_PREFERENCES,
  ...overrides,
});

const profile: CandidateProfileInput = {
  skills: ["adhesive formulation", "rheology"],
  jobTitles: ["Research Scientist"],
  yearsExperience: 6,
  degreeLevel: "PhD",
  fieldsOfStudy: ["polymer chemistry"],
  researchTopics: ["lignin binders"],
  seniority: "senior",
  preferredLocations: [],
  preferredCountries: [],
  remotePreference: "any",
  desiredSalaryMin: null,
  desiredSalaryMax: null,
  currency: null,
  employmentTypes: ["FULL_TIME"],
  minYearsExperience: null,
};

const job = (overrides: Partial<JobInput> = {}): JobInput => ({
  title: "Adhesive Formulation Chemist",
  company: "Sylvan Bond AB",
  description: "Adhesive formulation and rheology for wood bonding.",
  requirements: [],
  responsibilities: [],
  skills: ["adhesive formulation", "rheology"],
  location: "Gothenburg",
  country: null,
  isRemote: false,
  remoteType: "onsite",
  employmentType: "FULL_TIME",
  seniority: null,
  industry: null,
  salaryMin: 40000,
  salaryMax: 50000,
  currency: "SEK",
  salaryPeriod: null,
  visaSponsorship: null,
  publishedDaysAgo: 3,
  keywords: [],
  ...overrides,
});

describe("containsWholePhrase", () => {
  it("matches whole words and phrases, case and accent insensitive", () => {
    expect(containsWholePhrase("Meta Platforms Inc.", "meta")).toBe(true);
    expect(containsWholePhrase("Sylvan Bond AB", "sylvan bond")).toBe(true);
    expect(containsWholePhrase("Société Générale", "societe")).toBe(true);
    expect(containsWholePhrase("Senior Chemist", "SENIOR")).toBe(true);
  });

  it("does not match inside another word", () => {
    expect(containsWholePhrase("Metal Works", "meta")).toBe(false);
    expect(containsWholePhrase("Seniority Analyst", "senior")).toBe(false);
    expect(containsWholePhrase("Lead-free Solder Engineer", "lea")).toBe(false);
  });

  it("ignores empty exclusions", () => {
    expect(containsWholePhrase("Anything", "  ")).toBe(false);
  });
});

describe("findExclusion", () => {
  it("matches excluded companies against the company name", () => {
    expect(findExclusion({ title: "Chemist", company: "Amazon Web Services" }, prefs({ excludedCompanies: ["amazon"] }))).toEqual({
      kind: "company",
      value: "amazon",
    });
  });

  it("matches excluded keywords against the title only", () => {
    const p = prefs({ excludedKeywords: ["director"] });
    expect(findExclusion({ title: "Director of R&D", company: "Acme" }, p)).toEqual({ kind: "keyword", value: "director" });
    // A company called "Director Labs" is not a title match.
    expect(findExclusion({ title: "Chemist", company: "Director Labs" }, p)).toBeNull();
  });

  it("returns null when nothing is excluded", () => {
    expect(findExclusion({ title: "Senior Chemist", company: "Meta" }, prefs())).toBeNull();
  });
});

describe("applySalaryPreferences", () => {
  it("replaces the profile's salary expectation with the saved range", () => {
    const out = applySalaryPreferences(
      { ...profile, desiredSalaryMin: 1, desiredSalaryMax: 2, currency: "EUR" },
      prefs({ salaryMin: 45000, salaryMax: 65000, currency: "sek" })
    );
    expect(out.desiredSalaryMin).toBe(45000);
    expect(out.desiredSalaryMax).toBe(65000);
    expect(out.currency).toBe("SEK");
  });

  it("leaves the profile unchanged without a saved range", () => {
    const base = { ...profile, desiredSalaryMin: 1000 };
    expect(applySalaryPreferences(base, prefs({ currency: "SEK" }))).toBe(base);
  });

  it("changes the salary dimension of the fit score", () => {
    const posting = job({ salaryMin: 40000, salaryMax: 50000, currency: "SEK" });
    const inside = scoreMatch(applySalaryPreferences(profile, prefs({ salaryMin: 40000, salaryMax: 60000, currency: "SEK" })), posting);
    const outside = scoreMatch(applySalaryPreferences(profile, prefs({ salaryMin: 70000, currency: "SEK" })), posting);
    expect(inside.breakdown.salary).toBeGreaterThan(outside.breakdown.salary ?? 0);
    expect(inside.score).toBeGreaterThan(outside.score);
  });
});

describe("preferenceConcerns", () => {
  it("adds an exclusion concern and a below-minimum salary concern", () => {
    const concerns = preferenceConcerns(
      job({ company: "Meta", salaryMax: 30000, currency: "SEK" }),
      prefs({ excludedCompanies: ["Meta"], salaryMin: 45000, currency: "SEK" })
    );
    expect(concerns[0]).toBe(exclusionConcern({ kind: "company", value: "Meta" }));
    expect(concerns[1]).toMatch(/below your minimum of 45,000 SEK/);
  });

  it("does not compare salaries in different currencies", () => {
    expect(preferenceConcerns(job({ salaryMax: 3000, currency: "EUR" }), prefs({ salaryMin: 45000, currency: "SEK" }))).toEqual([]);
  });

  it("does not flag a posting without salary information", () => {
    expect(preferenceConcerns(job({ salaryMin: null, salaryMax: null }), prefs({ salaryMin: 45000 }))).toEqual([]);
  });
});

describe("withPreferenceConcerns", () => {
  it("puts preference concerns first without duplicating them", () => {
    const base = scoreMatch(profile, job({ title: "Senior Chemist" }));
    const p = prefs({ excludedKeywords: ["senior"] });
    const once = withPreferenceConcerns(base, job({ title: "Senior Chemist" }), p);
    const twice = withPreferenceConcerns(once, job({ title: "Senior Chemist" }), p);
    expect(once.concerns[0]).toMatch(/title contains "senior"/);
    expect(twice.concerns).toEqual(once.concerns);
    // The score itself is not changed by an exclusion.
    expect(once.score).toBe(base.score);
  });
});

describe("toSearchPreferences", () => {
  it("maps a settings row with Decimal-like salaries", () => {
    const decimal = (v: string) => ({ toString: () => v });
    expect(
      toSearchPreferences({
        excludedCompanies: ["Meta", " "],
        excludedKeywords: ["senior"],
        salaryMin: decimal("45000.00"),
        salaryMax: null,
        currency: "SEK",
      })
    ).toEqual({ excludedCompanies: ["Meta"], excludedKeywords: ["senior"], salaryMin: 45000, salaryMax: null, currency: "SEK" });
  });

  it("returns empty preferences for no row", () => {
    expect(toSearchPreferences(null)).toEqual(EMPTY_SEARCH_PREFERENCES);
  });
});
