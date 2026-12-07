/**
 * Hard-requirement gates (deterministic, pure).
 *
 * The weighted dimensions measure *how well* a profile fits. Some requirements
 * are not a matter of degree: a role that needs professional Swedish, a
 * software-engineering role for a chemist, or "PhD required" without a PhD is
 * a poor match however well the skills overlap. These rules come from the
 * job-search-agent scoring rubric ("Hard rejection override") and Job Radar's
 * Swedish-language penalty, generalised so they hold for any profile.
 *
 * A gate either caps the score (the job cannot rank above it) or subtracts a
 * fixed penalty. Every gate that fires is recorded on the result with a plain
 * explanation, so the user sees why a strong skills match still scores low.
 */
import type { CandidateProfileInput, GateFinding, JobInput, LanguageProficiency } from "./types";

// --- Languages ----------------------------------------------------------------

/** Language -> the names it appears under in English and Swedish job ads. */
const LANGUAGE_NAMES: Record<string, string[]> = {
  swedish: ["swedish", "svenska"],
  english: ["english", "engelska"],
  german: ["german", "deutsch", "tyska"],
  french: ["french", "franska"],
  danish: ["danish", "danska"],
  norwegian: ["norwegian", "norska"],
  finnish: ["finnish", "finska"],
  dutch: ["dutch", "nederländska"],
  italian: ["italian", "italienska"],
  spanish: ["spanish", "spanska"],
  portuguese: ["portuguese", "portugisiska"],
  polish: ["polish", "polska"],
  chinese: ["chinese", "mandarin", "kinesiska"],
  japanese: ["japanese", "japanska"],
};

/** Wording that makes a language a requirement ("fluent Swedish", "svenska i tal och skrift"). */
const REQUIRED_MARKERS =
  /\b(?:fluen(?:t|cy)|flytande|native|modersmål|professional|business[- ]level|excellent|very good|mycket goda|goda kunskaper|obehindrat|i tal och skrift|written and spoken|spoken and written|speak and write|talar och skriver|required|requirement|must|mandatory|essential|krav|proficien(?:t|cy)|c1|c2)\b/i;

/** Wording that makes it optional ("Swedish is a plus", "svenska är meriterande"). */
const OPTIONAL_MARKERS =
  /\b(?:plus|advantage|advantageous|merit|meriterande|fördel|preferred|nice to have|desirable|bonus|beneficial|welcome|not required|inte ett krav|not a requirement)\b/i;

const PROFICIENCY_RANK: Record<LanguageProficiency, number> = { native: 3, fluent: 3, conversational: 2, basic: 1 };

function sentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+|[\n•;]+/).map((s) => s.trim()).filter(Boolean);
}

/** Languages the posting requires at a professional level (by canonical name). */
export function requiredLanguages(job: Pick<JobInput, "title" | "description" | "requirements">): string[] {
  const found = new Set<string>();
  for (const sentence of sentences([job.title, job.description, ...job.requirements].join("\n"))) {
    const low = sentence.toLowerCase();
    if (OPTIONAL_MARKERS.test(low) || !REQUIRED_MARKERS.test(low)) continue;
    for (const [language, names] of Object.entries(LANGUAGE_NAMES)) {
      if (names.some((name) => new RegExp(`\\b${name}\\b`, "i").test(low))) found.add(language);
    }
  }
  return [...found];
}

const SWEDISH_FUNCTION_WORDS = new Set(["och", "att", "som", "för", "med", "vi", "du", "är", "på", "av", "till", "har", "inom", "eller", "din", "oss", "kommer", "erfarenhet", "arbeta", "tjänsten"]);

/** True when the ad itself is written in Swedish (it then usually needs Swedish at work). */
export function isWrittenInSwedish(text: string): boolean {
  const words = text.toLowerCase().match(/[\p{L}]+/gu) ?? [];
  if (words.length < 40) return false;
  const hits = words.filter((w) => SWEDISH_FUNCTION_WORDS.has(w)).length;
  return hits / words.length >= 0.12;
}

function candidateRank(profile: CandidateProfileInput, language: string): number {
  const names = LANGUAGE_NAMES[language] ?? [language];
  const entry = (profile.languages ?? []).find((l) => names.includes(l.language.trim().toLowerCase()));
  return entry ? PROFICIENCY_RANK[entry.proficiency] ?? 0 : 0;
}

function label(language: string): string {
  return language.charAt(0).toUpperCase() + language.slice(1);
}

function languageGates(profile: CandidateProfileInput, job: JobInput): GateFinding[] {
  const listed = profile.languages ?? [];
  const findings: GateFinding[] = [];
  const required = requiredLanguages(job);

  for (const language of required) {
    const rank = candidateRank(profile, language);
    if (rank >= 3) continue;
    if (listed.length === 0) {
      findings.push({
        key: "language",
        cap: null,
        penalty: 0,
        detail: `The posting asks for professional ${label(language)}; your Master CV lists no languages, so this could not be checked.`,
      });
      continue;
    }
    // A CV written in English rarely lists English; do not penalise its absence.
    if (rank === 0 && language === "english") continue;
    findings.push(
      rank === 2
        ? {
            key: "language",
            cap: null,
            penalty: 15,
            detail: `The posting asks for professional ${label(language)}; your Master CV lists it as conversational.`,
          }
        : {
            key: "language",
            cap: 20,
            penalty: 0,
            detail: `The posting requires professional ${label(language)}, which your Master CV does not list at that level.`,
          }
    );
  }

  // An ad written in Swedish signals Swedish as the working language even when
  // it never says so; a smaller penalty than an explicit requirement.
  if (!required.includes("swedish") && listed.length > 0 && candidateRank(profile, "swedish") < 3 && isWrittenInSwedish(`${job.title} ${job.description}`)) {
    findings.push({
      key: "language",
      cap: null,
      penalty: 10,
      detail: "The ad is written in Swedish, which usually means Swedish is the working language.",
    });
  }
  return findings;
}

// --- Software engineering -----------------------------------------------------

const SOFTWARE_TITLE =
  /\b(?:software|backend|back-end|frontend|front-end|full[- ]?stack|devops|site reliability|sre|web developer|app developer|mobile developer|ios developer|android developer|data engineer|machine learning engineer|ml engineer|platform engineer|cloud engineer|systemutvecklare|mjukvaruutvecklare|utvecklare|developer|programmer|programmerare)\b/i;
/** "Product developer", "formulation developer" and the like are not software roles. */
const NON_SOFTWARE_DEVELOPER =
  /\b(?:product|formulation|process|business|method|analytical|material|materials|application|recipe|chemistry|packaging|people|talent|sales)\s+(?:developer|utvecklare)\b/i;

export function isSoftwareRole(title: string): boolean {
  return SOFTWARE_TITLE.test(title) && !NON_SOFTWARE_DEVELOPER.test(title);
}

function softwareGate(profile: CandidateProfileInput, job: JobInput): GateFinding[] {
  if (!isSoftwareRole(job.title) || profile.jobTitles.length === 0) return [];
  if (profile.jobTitles.some(isSoftwareRole)) return [];
  return [
    {
      key: "software",
      cap: 30,
      penalty: 0,
      detail: "This is a software-engineering role; none of the roles in your Master CV is software engineering.",
    },
  ];
}

// --- PhD ----------------------------------------------------------------------

const PHD = /\b(?:ph\.?\s?d|doctorate|doctoral degree|doktorsexamen|doktorsgrad|disputerad)\b/i;
const PHD_ROLE = /\b(?:phd student|phd position|phd candidate|doctoral student|doctoral candidate|doktorand)\b/i;
const PHD_OPTIONAL = /\b(?:ph\.?\s?d|doctorate)\s+or\b|\bor\s+(?:a\s+)?(?:ph\.?\s?d|doctorate)\b/i;
const PHD_REQUIRED = /\b(?:required|requirement|must|mandatory|essential|krav|you have|you hold|completed|du har|hold a|holds a)\b/i;

export function requiresPhd(job: Pick<JobInput, "title" | "description" | "requirements">): boolean {
  return sentences([job.description, ...job.requirements].join("\n")).some((sentence) => {
    if (!PHD.test(sentence) || PHD_ROLE.test(sentence) || PHD_OPTIONAL.test(sentence)) return false;
    return PHD_REQUIRED.test(sentence) && !OPTIONAL_MARKERS.test(sentence);
  });
}

function hasPhd(profile: CandidateProfileInput): boolean {
  return [profile.degreeLevel ?? "", ...(profile.degrees ?? [])].some((d) => /\b(?:ph\.?\s?d|dphil|doctor|doktor)/i.test(d));
}

function phdGate(profile: CandidateProfileInput, job: JobInput): GateFinding[] {
  if (PHD_ROLE.test(job.title) || !requiresPhd(job) || hasPhd(profile)) return [];
  return [{ key: "phd", cap: null, penalty: 30, detail: "The posting requires a PhD, which your Master CV does not list." }];
}

// --- Experience level ------------------------------------------------------------

const ENTRY_LEVEL = /\b(?:entry[- ]level|junior|graduate|trainee|internship|intern|0\s*[-–]\s*2 years|nyexaminerad)\b/i;

function overqualifiedGate(profile: CandidateProfileInput, job: JobInput): GateFinding[] {
  if (profile.yearsExperience === null || profile.yearsExperience < 8) return [];
  if (!ENTRY_LEVEL.test(job.title) && !(job.seniority === "intern" || job.seniority === "junior")) return [];
  return [
    {
      key: "experience",
      cap: null,
      penalty: 15,
      detail: `This is an entry-level role; your Master CV shows about ${Math.round(profile.yearsExperience)} years of experience.`,
    },
  ];
}

// --- Apply ----------------------------------------------------------------------

export function evaluateGates(profile: CandidateProfileInput, job: JobInput): GateFinding[] {
  return [...languageGates(profile, job), ...softwareGate(profile, job), ...phdGate(profile, job), ...overqualifiedGate(profile, job)];
}

/** The score after gates: every penalty subtracted, then the lowest cap applied. */
export function applyGates(score: number, gates: GateFinding[]): number {
  const penalty = gates.reduce((sum, g) => sum + g.penalty, 0);
  const caps = gates.map((g) => g.cap).filter((c): c is number => c !== null);
  const capped = Math.min(score - penalty, ...(caps.length > 0 ? caps : [100]));
  return Math.max(0, Math.min(100, Math.round(capped)));
}
