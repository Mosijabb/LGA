import { describe, expect, it } from "vitest";

import { applySemanticDelta, scoreMatch } from "@/lib/matching/engine";
import { applyGates, evaluateGates, isSoftwareRole, isWrittenInSwedish, requiredLanguages, requiresPhd } from "@/lib/matching/gates";
import { estimateInterviewChance } from "@/lib/matching/interview-chance";
import { INTERVIEW_CHANCE_KEY, type CandidateProfileInput, type JobInput } from "@/lib/matching/types";

const profile: CandidateProfileInput = {
  skills: ["adhesive formulation", "polymer chemistry", "rheology", "lignin", "wood bonding"],
  jobTitles: ["R&D Lead", "Research Scientist"],
  yearsExperience: 9,
  degreeLevel: "BSc Applied Chemistry",
  degrees: ["PhD in Chemistry", "MSc Polymer Chemistry", "BSc Applied Chemistry"],
  fieldsOfStudy: ["chemistry"],
  researchTopics: ["bio-based adhesives"],
  seniority: "senior",
  preferredLocations: ["Gothenburg"],
  preferredCountries: ["Sweden"],
  remotePreference: "hybrid",
  desiredSalaryMin: null,
  desiredSalaryMax: null,
  currency: null,
  employmentTypes: ["FULL_TIME"],
  minYearsExperience: null,
  languages: [
    { language: "English", proficiency: "fluent" },
    { language: "Swedish", proficiency: "basic" },
    { language: "Persian", proficiency: "native" },
  ],
};

const job: JobInput = {
  title: "Senior Adhesive Chemist",
  company: "Sylvan Bond",
  description: "Develop bio-based adhesives for wood bonding. Polymer chemistry and rheology experience.",
  requirements: ["adhesive formulation", "polymer chemistry"],
  responsibilities: [],
  skills: ["adhesive formulation", "polymer chemistry", "rheology", "wood bonding"],
  location: "Göteborg",
  country: "Sweden",
  isRemote: false,
  remoteType: "hybrid",
  employmentType: "FULL_TIME",
  seniority: "senior",
  industry: null,
  salaryMin: null,
  salaryMax: null,
  currency: null,
  salaryPeriod: null,
  visaSponsorship: null,
  publishedDaysAgo: 2,
  keywords: [],
};

describe("requiredLanguages", () => {
  it.each([
    ["Fluent Swedish is required.", ["swedish"]],
    ["Du talar och skriver svenska och engelska obehindrat.", ["swedish", "english"]],
    ["Mycket goda kunskaper i svenska i tal och skrift.", ["swedish"]],
    ["Swedish is a plus.", []],
    ["Svenska är meriterande men inget krav.", []],
    ["We work in an international team.", []],
  ])("%s", (text, expected) => {
    expect(requiredLanguages({ title: "Chemist", description: text, requirements: [] }).sort()).toEqual([...expected].sort());
  });
});

describe("requiresPhd", () => {
  it.each([
    ["A PhD in chemistry is required.", true],
    ["You hold a PhD in polymer science.", true],
    ["MSc or PhD in chemistry.", false],
    ["A PhD is an advantage.", false],
    ["We are recruiting a PhD student in wood chemistry; a PhD student position is required.", false],
  ])("%s -> %s", (text, expected) => {
    expect(requiresPhd({ title: "Scientist", description: text, requirements: [] })).toBe(expected);
  });
});

describe("isSoftwareRole", () => {
  it("separates software roles from chemistry 'developer' titles", () => {
    expect(isSoftwareRole("Senior Backend Developer")).toBe(true);
    expect(isSoftwareRole("Systemutvecklare Java")).toBe(true);
    expect(isSoftwareRole("Formulation Developer – Adhesives")).toBe(false);
    expect(isSoftwareRole("Produktutvecklare trälim")).toBe(false);
    expect(isSoftwareRole("Process Developer")).toBe(false);
  });
});

describe("isWrittenInSwedish", () => {
  it("detects a Swedish ad by its function words", () => {
    const sv = "Vi söker nu en kemist som vill arbeta med utveckling av lim för trä. Du har erfarenhet av polymerkemi och kommer att arbeta i ett team med fokus på hållbara material. I tjänsten ingår att planera och genomföra försök, analysera resultat och rapportera till oss och våra kunder. Du är noggrann och har en högskoleexamen inom kemi eller motsvarande.";
    expect(isWrittenInSwedish(sv)).toBe(true);
    expect(isWrittenInSwedish(job.description.repeat(4))).toBe(false);
  });
});

describe("evaluateGates / applyGates", () => {
  it("caps a strong match that requires professional Swedish the profile lacks", () => {
    const gated = { ...job, description: `${job.description} Fluent Swedish is required.` };
    const gates = evaluateGates(profile, gated);
    expect(gates).toEqual([expect.objectContaining({ key: "language", cap: 20 })]);
    const result = scoreMatch(profile, gated);
    expect(result.score).toBeLessThanOrEqual(20);
    expect(result.band).toBe("POOR");
    expect(result.ungatedScore).toBeGreaterThan(result.score);
    expect(result.concerns[0]).toMatch(/professional Swedish/);
    expect(result.reasons[0]).toMatch(/hard requirement/i);
  });

  it("penalises conversational level instead of capping", () => {
    const conversational = { ...profile, languages: [{ language: "Swedish", proficiency: "conversational" as const }] };
    const gates = evaluateGates(conversational, { ...job, description: "Fluent Swedish is required." });
    expect(gates).toEqual([expect.objectContaining({ key: "language", cap: null, penalty: 15 })]);
  });

  it("only notes the requirement when the CV lists no languages", () => {
    const gates = evaluateGates({ ...profile, languages: [] }, { ...job, description: "Fluent Swedish is required." });
    expect(gates).toEqual([expect.objectContaining({ cap: null, penalty: 0 })]);
  });

  it("does not penalise an unlisted English requirement", () => {
    const noEnglish = { ...profile, languages: [{ language: "Swedish", proficiency: "native" as const }] };
    expect(evaluateGates(noEnglish, { ...job, description: "Fluent English is required." })).toEqual([]);
  });

  it("caps a software-engineering role for a non-software career", () => {
    const gates = evaluateGates(profile, { ...job, title: "Full Stack Developer" });
    expect(gates).toEqual([expect.objectContaining({ key: "software", cap: 30 })]);
    expect(evaluateGates({ ...profile, jobTitles: ["Software Engineer"] }, { ...job, title: "Full Stack Developer" })).toEqual([]);
  });

  it("subtracts 30 for 'PhD required' only when no degree is a PhD", () => {
    const phdJob = { ...job, description: "A PhD in chemistry is required." };
    expect(evaluateGates(profile, phdJob)).toEqual([]);
    expect(evaluateGates({ ...profile, degrees: ["MSc Chemistry"], degreeLevel: "MSc" }, phdJob)).toEqual([
      expect.objectContaining({ key: "phd", penalty: 30 }),
    ]);
  });

  it("subtracts 15 for an entry-level role with 8+ years of experience", () => {
    expect(evaluateGates(profile, { ...job, title: "Junior Lab Technician", seniority: "junior" })).toEqual([
      expect.objectContaining({ key: "experience", penalty: 15 }),
    ]);
  });

  it("applies every penalty, then the lowest cap", () => {
    expect(applyGates(80, [{ key: "phd", cap: null, penalty: 30, detail: "" }, { key: "language", cap: 20, penalty: 0, detail: "" }])).toBe(20);
    expect(applyGates(10, [{ key: "phd", cap: null, penalty: 30, detail: "" }])).toBe(0);
  });

  it("keeps a cap when a semantic delta is applied", () => {
    const capped = scoreMatch(profile, { ...job, description: "Fluent Swedish is required." });
    expect(applySemanticDelta(capped, 8).score).toBeLessThanOrEqual(20);
  });

  it("leaves a clean match untouched", () => {
    const result = scoreMatch(profile, job);
    expect(result.gates).toBeUndefined();
    expect(result.ungatedScore).toBeUndefined();
  });
});

describe("estimateInterviewChance", () => {
  it("adds the preferred-city boost through city aliases (Göteborg = Gothenburg) and freshness", () => {
    const { chance, factors } = estimateInterviewChance(80, profile, job);
    // 80 × 0.72 = 57.6, +16 city, +5 non-academic, +6 fresh
    expect(chance).toBe(85);
    expect(factors).toEqual(["In one of your preferred cities.", "Posted in the last 3 days."]);
  });

  it("uses the country when the city is not preferred, with local country names", () => {
    const { chance } = estimateInterviewChance(80, profile, { ...job, location: "Lund", country: "Sverige", publishedDaysAgo: 10 });
    expect(chance).toBe(Math.round(57.6 + 10 + 5));
  });

  it("is lower for academic posts and stale ads, and stays within 5-98", () => {
    expect(estimateInterviewChance(80, profile, { ...job, title: "Postdoc in wood adhesives", location: "Tokyo", country: "Japan", publishedDaysAgo: 40 }).chance).toBe(
      Math.round(57.6 - 10 - 8)
    );
    expect(estimateInterviewChance(0, profile, { ...job, location: "Tokyo", country: "Japan", publishedDaysAgo: 40 }).chance).toBe(5);
  });

  it("is stored in the breakdown under its own key", () => {
    expect(scoreMatch(profile, job).breakdown[INTERVIEW_CHANCE_KEY]).toBeGreaterThan(0);
  });
});
