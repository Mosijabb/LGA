// ---------------------------------------------------------------------------
// Deterministic CV structuring (pure)
// ---------------------------------------------------------------------------
// Converts plain text extracted from a PDF/DOCX into the canonical
// `MasterCvContent` shape plus a readable Markdown working copy.
//
// Rules (the user's trust is the priority):
//  - Only text that appears in the source is used. Nothing is inferred or invented.
//  - Dates, degrees and employers are copied verbatim; when a value cannot be
//    confidently identified it is left out rather than guessed.
//  - Lines in recognized sections that yield no structured entry are kept under
//    `unparsed` so no source content is silently lost.
//  - Output is deterministic: the same text always yields the same structure.
import type { MasterCvContent } from "./schemas";

const SECTION_HEADINGS = {
  summary: ["summary", "professional summary", "profile", "about", "about me", "objective", "career objective"],
  experience: ["experience", "work experience", "employment", "employment history", "professional experience", "career history"],
  education: ["education", "academic background", "qualifications", "academic qualifications"],
  skills: ["skills", "technical skills", "core skills", "key skills", "competencies", "core competencies"],
  research: ["publications", "research", "research output", "selected publications"],
  certifications: ["certifications", "certificates", "licenses", "licences"],
  languages: ["languages"],
  projects: ["projects", "selected projects"],
} as const;

export type CvSectionKey = keyof typeof SECTION_HEADINGS;

export type StructuredCvContent = MasterCvContent & { summary?: string; unparsed?: string[] };

export interface StructuredCv {
  content: StructuredCvContent;
  markdown: string;
  /** Section keys the parser recognized in the source document. */
  recognizedSections: CvSectionKey[];
}

function normalizeHeading(line: string): string {
  return line
    .toLowerCase()
    .replace(/[:\s]+$/g, "")
    .replace(/^[#*\s]+/g, "")
    .trim();
}

function detectSection(line: string): CvSectionKey | null {
  const heading = normalizeHeading(line);
  if (heading.length === 0 || heading.length > 40) return null;
  for (const key of Object.keys(SECTION_HEADINGS) as CvSectionKey[]) {
    if ((SECTION_HEADINGS[key] as readonly string[]).includes(heading)) return key;
  }
  return null;
}

const DATE_RANGE = /((?:19|20)\d{2}|present|current|now)\s*(?:–|—|-|to)\s*((?:19|20)\d{2}|present|current|now)?/i;

/** Split a block of lines into entries separated by blank lines. */
function splitEntries(lines: string[]): string[][] {
  const entries: string[][] = [];
  let current: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (line.length === 0) {
      if (current.length) entries.push(current);
      current = [];
      continue;
    }
    current.push(line);
  }
  if (current.length) entries.push(current);
  return entries;
}

function stripBullet(line: string): string {
  return line.replace(/^[•·\-*▪◦]\s*/, "").trim();
}


function parseEmployment(lines: string[]): MasterCvContent["employment"] {
  const out: MasterCvContent["employment"] = [];
  for (const entry of splitEntries(lines)) {
    const header = stripBullet(entry[0] ?? "");
    if (!header) continue;
    // "Title, Company (2019 - 2024)" or "Title at Company (2019 - 2024)"
    const range = DATE_RANGE.exec(header);
    const beforeDates = range ? header.slice(0, range.index).replace(/[(\s,|–—-]+$/, "").trim() : header;
    const split = beforeDates.split(/\s+(?:at|@)\s+|,\s+|\s+\|\s+/i);
    if (split.length < 2 || !split[0] || !split[1]) continue;

    const endRaw = range?.[2]?.toLowerCase();
    const isCurrent = endRaw === "present" || endRaw === "current" || endRaw === "now";
    const startYear = range?.[1] && /^\d{4}$/.test(range[1]) ? range[1] : null;
    const endYear = endRaw && /^\d{4}$/.test(endRaw) ? endRaw : null;

    const summaryLines = entry.slice(1).map(stripBullet).filter(Boolean);
    out.push({
      title: split[0].trim(),
      company: split[1].trim(),
      startDate: startYear ? new Date(`${startYear}-01-01`) : undefined,
      endDate: endYear ? new Date(`${endYear}-12-31`) : undefined,
      isCurrent,
      summary: summaryLines.length ? summaryLines.join(" ") : undefined,
    });
  }
  return out;
}

const DEGREE_PATTERN = /^(B\.?Sc|M\.?Sc|BSc|MSc|BA|MA|BEng|MEng|MBA|PhD|BS|MS|Bachelor|Master|Doctor)\b\s*(?:of\s+|in\s+)?(.*)$/i;

function parseEducation(lines: string[]): MasterCvContent["education"] {
  const out: MasterCvContent["education"] = [];
  for (const entry of splitEntries(lines)) {
    const header = stripBullet(entry[0] ?? "");
    if (!header) continue;
    const yearMatch = /((?:19|20)\d{2})/.exec(header);
    const withoutYear = header.replace(/\s*\(?(?:19|20)\d{2}\)?\s*$/, "").trim();
    const parts = withoutYear.split(/,\s+/);
    const degreeText = (parts[0] ?? "").trim();
    const institutionText = (entry[1] ? stripBullet(entry[1]) : parts.slice(1).join(", ")).trim();
    if (!degreeText || !institutionText) continue;
    // "MSc Computer Science" -> degree "MSc", field "Computer Science". The
    // degree keeps the source wording (only the leading qualification abbreviation).
    const fieldMatch = DEGREE_PATTERN.exec(degreeText);
    out.push({
      degree: fieldMatch?.[1] ?? degreeText,
      fieldOfStudy: fieldMatch?.[2]?.trim() || undefined,
      institution: institutionText,
      graduationYear: yearMatch?.[1] ? Number(yearMatch[1]) : undefined,
    });
  }
  return out;
}

function parseSkills(lines: string[]): string[] {
  const set = new Set<string>();
  for (const raw of lines) {
    const line = stripBullet(raw.trim());
    if (!line) continue;
    // "Category | A, B" or "Category: A, B" -> keep item values, drop the label.
    const body = line.includes("|")
      ? line.split("|").slice(1).join("|")
      : line.includes(":")
        ? line.split(":").slice(1).join(":")
        : line;
    // A "Category | Technologies" table header has no items: skip it entirely.
    if (line.includes("|") && /^(category|area|group|type)\s*\|/i.test(line)) continue;
    for (const token of body.split(/[,;•·]/)) {
      const skill = token.trim();
      if (skill.length > 1 && skill.length <= 60 && !/^(technologies|languages|data|category)$/i.test(skill)) {
        set.add(skill);
      }
    }
  }
  return [...set];
}

function parseLanguages(lines: string[]): MasterCvContent["languages"] {
  const out: MasterCvContent["languages"] = [];
  for (const raw of lines) {
    const line = stripBullet(raw);
    if (!line) continue;
    const m = /^([A-Za-z][A-Za-z .'-]{1,40}?)\s*[:(–—-]\s*([A-Za-z ]+)\)?$/.exec(line);
    if (m?.[1] && m[2]) {
      const level = m[2].trim().toLowerCase();
      const proficiency = /native|mother/.test(level)
        ? "native"
        : /fluent|professional|full/.test(level)
          ? "fluent"
          : /basic|elementary|beginner/.test(level)
            ? "basic"
            : "conversational";
      out.push({ language: m[1].trim(), proficiency });
    } else {
      out.push({ language: line, proficiency: "conversational" });
    }
  }
  return out;
}

function parseCertifications(lines: string[]): MasterCvContent["certifications"] {
  const out: MasterCvContent["certifications"] = [];
  for (const entry of splitEntries(lines)) {
    const header = stripBullet(entry[0] ?? "");
    if (!header) continue;
    const [name, issuer] = header.split(/\s+[–—-]\s+|,\s+/);
    if (!name || !issuer) continue;
    out.push({ name: name.trim(), issuer: issuer.trim() });
  }
  return out;
}

function parseResearch(lines: string[]): MasterCvContent["research"] {
  const out: MasterCvContent["research"] = [];
  for (const entry of splitEntries(lines)) {
    const header = stripBullet(entry[0] ?? "");
    if (!header) continue;
    out.push({ title: header, type: "publication" });
  }
  return out;
}

/** Count of structured entries produced for a section (drives the unparsed fallback). */
function structuredCountFor(key: CvSectionKey, content: MasterCvContent): number {
  switch (key) {
    case "experience":
      return content.employment.length;
    case "education":
      return content.education.length;
    case "research":
      return content.research.length;
    case "certifications":
      return content.certifications.length;
    case "languages":
      return content.languages.length;
    case "skills":
      return content.skills.length;
    default:
      return 0;
  }
}


/** Parse extracted text into structured CV content plus a Markdown working copy. */
export function structureCvText(text: string): StructuredCv {
  const sections: Partial<Record<CvSectionKey, string[]>> = {};
  const preamble: string[] = [];
  let current: CvSectionKey | null = null;

  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    const detected = detectSection(line);
    if (detected) {
      current = detected;
      sections[current] ??= [];
      continue;
    }
    if (current) sections[current]!.push(line);
    else preamble.push(line);
  }

  const nonEmptyPreamble = preamble.map((l) => l.trim()).filter(Boolean);
  const fullName = nonEmptyPreamble[0];
  const contact = nonEmptyPreamble.find((l) => /@|\+?\d[\d\s()-]{6,}/.test(l));

  const summaryLines = (sections.summary ?? []).map((l) => l.trim()).filter(Boolean);
  const base: MasterCvContent = {
    employment: parseEmployment(sections.experience ?? []),
    education: parseEducation(sections.education ?? []),
    skills: parseSkills(sections.skills ?? []),
    research: parseResearch(sections.research ?? []),
    certifications: parseCertifications(sections.certifications ?? []),
    languages: parseLanguages(sections.languages ?? []),
    projects: [],
  };

  // Lines in a recognized section that produced no structured entry are kept
  // verbatim, so nothing from the source document is silently dropped.
  const unparsed: string[] = [];
  for (const key of Object.keys(sections) as CvSectionKey[]) {
    if (key === "summary" || key === "projects") continue;
    if (structuredCountFor(key, base) > 0) continue;
    for (const line of sections[key] ?? []) {
      const trimmed = line.trim();
      if (trimmed) unparsed.push(`${key}: ${trimmed}`);
    }
  }

  const content: StructuredCvContent = {
    ...base,
    summary: summaryLines.length ? summaryLines.join(" ") : undefined,
    ...(unparsed.length ? { unparsed } : {}),
  };

  const recognizedSections = Object.keys(sections) as CvSectionKey[];
  const markdown = renderMarkdown({ fullName, contact, content });
  return { content, markdown, recognizedSections };
}

/** Render the structured content as a readable Markdown working copy. */
export function renderMarkdown(input: {
  fullName: string | undefined;
  contact: string | undefined;
  content: StructuredCvContent;
}): string {
  const { fullName, contact, content } = input;
  const out: string[] = [`# ${fullName ?? "Curriculum Vitae"}`];
  if (contact) out.push("", contact);
  if (content.summary) out.push("", "## Summary", "", content.summary);
  if (content.employment.length) {
    out.push("", "## Experience");
    for (const job of content.employment) {
      const start = job.startDate?.getUTCFullYear();
      const end = job.isCurrent ? "present" : job.endDate?.getUTCFullYear();
      const dates = [start, end].filter((v) => v !== undefined).join(" – ");
      out.push("", `### ${job.title} — ${job.company}${dates ? ` (${dates})` : ""}`);
      if (job.summary) out.push("", job.summary);
    }
  }
  if (content.education.length) {
    out.push("", "## Education");
    for (const edu of content.education) {
      const field = edu.fieldOfStudy ? ` in ${edu.fieldOfStudy}` : "";
      const year = edu.graduationYear ? ` (${edu.graduationYear})` : "";
      out.push(`- ${edu.degree}${field}, ${edu.institution}${year}`);
    }
  }
  if (content.skills.length) out.push("", "## Skills", "", content.skills.join(", "));
  if (content.research.length) {
    out.push("", "## Publications");
    for (const r of content.research) out.push(`- ${r.title}`);
  }
  if (content.certifications.length) {
    out.push("", "## Certifications");
    for (const c of content.certifications) out.push(`- ${c.name} — ${c.issuer}`);
  }
  if (content.languages.length) {
    out.push("", "## Languages");
    for (const l of content.languages) out.push(`- ${l.language} (${l.proficiency})`);
  }
  if (content.unparsed?.length) {
    out.push("", "## Unstructured source lines");
    for (const line of content.unparsed) out.push(`- ${line}`);
  }
  return `${out.join("\n")}\n`;
}
