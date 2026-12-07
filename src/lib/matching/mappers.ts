/**
 * Mappers between the persisted profile/job models and the matching engine's
 * input types. This keeps the engine decoupled from Prisma while ensuring the
 * engine receives only facts that exist in the data (never synthesized values).
 */
import type { JobListing, MasterCv } from "@prisma/client";

import type { CandidateProfileInput, EmploymentTypeNorm, JobInput, LanguageProficiency, RemoteNorm, SeniorityNorm } from "./types";

/** Normalize a Prisma enum-ish employment string to the engine's form. */
export function normalizeEmploymentType(raw: string | null | undefined): EmploymentTypeNorm | null {
  if (!raw) return null;
  const v = raw.trim().toUpperCase().replace(/[\s-]+/g, "_");
  switch (v) {
    case "FULL_TIME":
    case "FULLTIME":
    case "FULL_TIME_POSITION":
      return "FULL_TIME";
    case "PART_TIME":
    case "PARTTIME":
      return "PART_TIME";
    case "CONTRACT":
    case "CONTRACTOR":
      return "CONTRACT";
    case "INTERNSHIP":
    case "INTERNS":
      return "INTERNSHIP";
    case "APPRENTICESHIP":
      return "APPRENTICESHIP";
    case "TEMPORARY":
    case "TEMP":
      return "TEMPORARY";
    default:
      return "OTHER";
  }
}

/** Normalize a remote string to a work-arrangement form. */
export function normalizeRemote(raw: string | null | undefined, isRemote?: boolean | null): RemoteNorm {
  const v = (raw ?? "").toLowerCase();
  if (v.includes("remote")) return "remote";
  if (v.includes("hybrid")) return "hybrid";
  if (v.includes("onsite") || v.includes("on-site") || v.includes("on site") || v.includes("office")) return "onsite";
  if (isRemote === true) return "remote";
  if (isRemote === false) return "onsite";
  return "unknown";
}

/** Best-effort seniority detection from a title. Returns "unknown" when not inferable. */
export function detectSeniority(title: string): SeniorityNorm {
  const t = title.toLowerCase();
  if (/\bintern\b|\bapprentice\b|\bjunior\b|\bgraduate\b|\bentry[- ]level\b|\be\.i\./.test(t)) return "junior";
  if (/\bsenior\b|\blead\b|\bprincipal\b|\bstaff\b|\bfounder\b|\bhead of\b|\blead\b|\blead\n/.test(t)) return "senior";
  if (/\bdirector\b|\bhead of\b|\bfounder\b|\bvp\b|\bvice president\b|\bchief\b|\cto\b/.test(t)) return "head";
  if (/\bmid\b|\bmiddle\b/.test(t)) return "mid";
  return "unknown";
}

/** Build a `JobInput` from a persisted `JobListing` and its source text. */
export function jobListingToInput(job: JobListing, extras?: { description?: string; requirements?: string[]; responsibilities?: string[] }): JobInput {
  const description =
    extras?.description ??
    [job.title, job.location ?? "", job.salaryRaw ?? "", job.employmentType ?? "", job.currency ?? ""]
      .filter(Boolean)
      .join(" ");
  const requirements = extras?.requirements ?? [];
  const responsibilities = extras?.responsibilities ?? [];
  const skills = extractSkillsFromText(`${job.title} ${description} ${requirements.join(" ")}`);
  const remoteType = normalizeRemote(null, job.isRemote);

  const daysAgo = job.firstSeenAt
    ? Math.max(0, Math.floor((Date.now() - job.firstSeenAt.getTime()) / 86_400_000))
    : null;

  return {
    title: job.title,
    company: job.company,
    description,
    requirements,
    responsibilities,
    skills,
    location: job.location,
    country: null,
    isRemote: job.isRemote,
    remoteType,
    employmentType: normalizeEmploymentType(job.employmentType),
    seniority: detectSeniority(job.title),
    industry: null,
    salaryMin: toNumber(job.salaryMin),
    salaryMax: toNumber(job.salaryMax),
    currency: job.currency,
    salaryPeriod: null,
    visaSponsorship: null,
    publishedDaysAgo: daysAgo,
    keywords: [],
  };
}

function toNumber(value: { toString(): string } | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value.toString());
  return Number.isFinite(n) ? n : null;
}

/** Extract a small, conservative skill candidate list from free text. */
function extractSkillsFromText(text: string): string[] {
  const known = [
    "python", "javascript", "typescript", "react", "node.js", "java", "go", "rust", "sql", "html", "css",
    "machine learning", "deep learning", "data science", "statistics", "r", "sas", "excel", "power bi",
    "polymer", "rheology", "gpc", "spectroscopy", "nmr", "xrf", "xrd", "materials science", "chemistry",
    "lab automation", "linux", "docker", "kubernetes", "aws", "azure", "gcp", "communication", "leadership",
    "project management", "requirements", "testing", "ci/cd", "tensorflow", "pytorch", "scikit-learn",
    "research", "publications", "grant writing", "collaboration", "problem solving", "analytical",
  ];
  // Whole-token matching: a substring test would treat "r" as a skill inside
  // "Amer" and "go" inside "good". Multi-word skills are matched as phrases.
  const lower = text.toLowerCase();
  return known.filter((skill) => {
    const pattern = new RegExp(`(^|[^a-z0-9+#.])${escapeRegExp(skill)}($|[^a-z0-9+#])`);
    return pattern.test(lower);
  });
}

/** Build a `CandidateProfileInput` from a master CV and optional stored profile. */
export function masterCvToProfile(
  master: MasterCv,
  storedProfile?: { profileJson: unknown; skillsJson: unknown; seniority: string | null } | null
): CandidateProfileInput {
  // Prefer the explicitly stored, validated profile when present; otherwise derive
  // conservatively from the master content. Never synthesize facts.
  if (storedProfile && storedProfile.profileJson && typeof storedProfile.profileJson === "object") {
    const p = storedProfile.profileJson as Partial<CandidateProfileInput>;
    return {
      skills: Array.isArray(p.skills) ? p.skills.map(String) : [],
      jobTitles: Array.isArray(p.jobTitles) ? p.jobTitles.map(String) : [],
      yearsExperience: typeof p.yearsExperience === "number" ? p.yearsExperience : null,
      degreeLevel: p.degreeLevel ?? null,
      fieldsOfStudy: Array.isArray(p.fieldsOfStudy) ? p.fieldsOfStudy.map(String) : [],
      researchTopics: Array.isArray(p.researchTopics) ? p.researchTopics.map(String) : [],
      seniority: (p.seniority as SeniorityNorm) ?? "unknown",
      preferredLocations: Array.isArray(p.preferredLocations) ? p.preferredLocations.map(String) : [],
      preferredCountries: Array.isArray(p.preferredCountries) ? p.preferredCountries.map(String) : [],
      remotePreference: p.remotePreference ?? "any",
      desiredSalaryMin: p.desiredSalaryMin ?? null,
      desiredSalaryMax: p.desiredSalaryMax ?? null,
      currency: p.currency ?? null,
      employmentTypes: Array.isArray(p.employmentTypes) ? (p.employmentTypes as EmploymentTypeNorm[]) : [],
      minYearsExperience: p.minYearsExperience ?? null,
      languages: Array.isArray(p.languages) ? languagesFrom(p.languages) : languagesFrom((master.contentJson as Record<string, unknown> | null)?.languages),
      degrees: Array.isArray(p.degrees) ? p.degrees.map(String) : degreesFrom((master.contentJson as Record<string, unknown> | null)?.education),
    };
  }

  // Fallback: derive from the master content JSON shape (validated loosely).
  // Canonical keys (`employment`, `research` objects) are preferred; legacy keys
  // (`experience`, `publications`) are still read so older rows keep working.
  const content = (master.contentJson ?? {}) as Record<string, unknown>;
  const skills = Array.isArray(content.skills) ? (content.skills as unknown[]).map(String) : [];
  const experience = Array.isArray(content.employment)
    ? (content.employment as Record<string, unknown>[])
    : Array.isArray(content.experience)
      ? (content.experience as Record<string, unknown>[])
      : [];
  const education = Array.isArray(content.education) ? (content.education as Record<string, unknown>[]) : [];
  const research = Array.isArray(content.research) ? (content.research as unknown[]).map(researchLabel) : [];
  const publications = Array.isArray(content.publications) ? (content.publications as unknown[]).map(researchLabel) : [];

  const years = computeYearsExperience(experience);
  const degree = education.length > 0 ? String(education[education.length - 1]?.degree ?? "") : null;
  const fields = education
    .map((e) => (e.field ?? e.fieldOfStudy ?? e.subject) as unknown)
    .filter((f): f is string => typeof f === "string");
  const jobTitles = experience.map((e) => (e.title ?? e.role ?? e.position) as unknown).filter((t): t is string => typeof t === "string");

  const preferences = (master.preferencesJson ?? {}) as Record<string, unknown>;
  const locations = Array.isArray(preferences.locations) ? (preferences.locations as unknown[]).map(String) : [];
  const countries = Array.isArray(preferences.countries) ? (preferences.countries as unknown[]).map(String) : [];
  const remote = preferences.remote === "remote" || preferences.remote === "hybrid" || preferences.remote === "onsite"
    ? (preferences.remote as "remote" | "hybrid" | "onsite")
    : "any";
  const salaryMin = typeof preferences.salaryMin === "number" ? preferences.salaryMin : null;
  const salaryMax = typeof preferences.salaryMax === "number" ? preferences.salaryMax : null;
  const currency = typeof preferences.currency === "string" ? preferences.currency : null;
  const employmentTypes: EmploymentTypeNorm[] = Array.isArray(preferences.employmentTypes)
    ? (preferences.employmentTypes as unknown[]).map((t) => normalizeEmploymentType(String(t)) ?? "OTHER")
    : ["FULL_TIME"];
  const seniority = content.seniority ? String(content.seniority) : "unknown";

  return {
    skills,
    jobTitles: jobTitles.slice(0, 10),
    yearsExperience: years,
    degreeLevel: degree,
    fieldsOfStudy: fields,
    researchTopics: [...research, ...publications].filter((t) => t.length > 0),
    seniority: (seniority as SeniorityNorm) ?? "unknown",
    preferredLocations: locations,
    preferredCountries: countries,
    remotePreference: remote,
    desiredSalaryMin: salaryMin,
    desiredSalaryMax: salaryMax,
    currency,
    employmentTypes,
    minYearsExperience: typeof preferences.minYearsExperience === "number" ? preferences.minYearsExperience : null,
    languages: languagesFrom(content.languages),
    degrees: degreesFrom(education),
  };
}

const PROFICIENCIES = new Set<LanguageProficiency>(["native", "fluent", "conversational", "basic"]);

/** Master CV `languages` -> `{ language, proficiency }` (unknown levels read as conversational, the schema default). */
function languagesFrom(value: unknown): NonNullable<CandidateProfileInput["languages"]> {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "object" && item !== null ? (item as Record<string, unknown>) : null))
    .filter((item): item is Record<string, unknown> => item !== null && typeof item.language === "string" && item.language.trim() !== "")
    .map((item) => {
      const level = String(item.proficiency ?? "").toLowerCase() as LanguageProficiency;
      return { language: String(item.language), proficiency: PROFICIENCIES.has(level) ? level : "conversational" };
    });
}

function degreesFrom(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((e) => (typeof e === "object" && e !== null ? (e as Record<string, unknown>).degree : null))
    .filter((d): d is string => typeof d === "string" && d.trim() !== "");
}

/** Sum month-span overlap across experience entries to approximate years. */
function computeYearsExperience(experience: Record<string, unknown>[]): number | null {
  if (experience.length === 0) return null;
  let totalMonths = 0;
  for (const entry of experience) {
    const start = entry.startDate ?? entry.start ?? entry.from;
    const end = entry.endDate ?? entry.end ?? entry.to ?? null;
    const s = toDate(start);
    const e = toDate(end) ?? new Date();
    if (!s) continue;
    const months = (e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24 * 30.44);
    if (months > 0) totalMonths += months;
  }
  if (totalMonths <= 0) return null;
  return Math.round((totalMonths / 12) * 10) / 10;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Research entries are objects `{ title }` in canonical content, or plain strings in legacy content. */
function researchLabel(item: unknown): string {
  if (typeof item === "string") return item;
  if (item && typeof item === "object" && typeof (item as { title?: unknown }).title === "string") {
    return (item as { title: string }).title;
  }
  return "";
}

function toDate(value: unknown): Date | null {
  if (value instanceof Date) return value;
  if (typeof value === "string" || typeof value === "number") {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}
