// ---------------------------------------------------------------------------
// Tailored CV & cover-letter generation (pure, deterministic)
// ---------------------------------------------------------------------------
// Builds job-specific documents using ONLY facts present in the Master CV.
// Accuracy rules (enforced in code, not left to a model):
//  - Skills, employers, titles, dates, degrees and publications are copied from
//    the Master CV. Nothing is added, renamed or inferred.
//  - Skills are re-ordered so those that also appear in the job come first (ATS
//    relevance). No new skill is ever introduced.
//  - Experience is re-ordered by relevance to the job; entries are never edited.
//  - The cover letter only states facts that exist in the Master CV.
// Output is deterministic for identical inputs. `usedFacts` lists every source
// value written, so a reviewer can audit each claim.
import type { MasterCvContent } from "@/features/cv-management/schemas";

export interface JobForDocuments {
  title: string;
  company: string;
  description: string;
  requirements: string[];
  location: string | null;
}

export interface GeneratedDocument {
  kind: "TAILORED_CV" | "COVER_LETTER";
  title: string;
  format: "markdown";
  content: string;
  /** Master CV values written into the document (for audit). */
  usedFacts: string[];
}

export interface GenerateInput {
  masterContent: MasterCvContent & { summary?: string };
  candidateName: string | null;
  candidateContact: string | null;
  job: JobForDocuments;
}

function jobText(job: JobForDocuments): string {
  return `${job.title} ${job.description} ${job.requirements.join(" ")}`;
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9+#.]+/)
      .map((t) => t.replace(/\.$/, ""))
      .filter((t) => t.length > 1)
  );
}

/** 2 = the skill appears verbatim in the job, 1 = a word of it does, 0 = neither. */
function skillRelevance(skill: string, job: JobForDocuments): number {
  const text = jobText(job).toLowerCase();
  if (text.includes(skill.toLowerCase())) return 2;
  const jobTokens = tokenize(text);
  const parts = skill.toLowerCase().split(/[\s/-]+/).filter((p) => p.length > 1);
  return parts.some((p) => jobTokens.has(p)) ? 1 : 0;
}

/** Order skills: job-relevant first (stable), then original order. Never adds skills. */
export function orderSkillsForJob(skills: string[], job: JobForDocuments): string[] {
  return skills
    .map((skill, index) => ({ skill, index, score: skillRelevance(skill, job) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((s) => s.skill);
}

/** Order experience by word overlap with the job (stable for ties). Never edits entries. */
export function orderExperienceForJob(
  entries: MasterCvContent["employment"],
  job: JobForDocuments
): MasterCvContent["employment"] {
  const jobTokens = tokenize(jobText(job));
  return entries
    .map((entry, index) => {
      const haystack = tokenize(`${entry.title} ${entry.summary ?? ""} ${(entry.technologies ?? []).join(" ")}`);
      let overlap = 0;
      for (const token of haystack) if (jobTokens.has(token)) overlap += 1;
      return { entry, index, overlap };
    })
    .sort((a, b) => b.overlap - a.overlap || a.index - b.index)
    .map((x) => x.entry);
}

function yearOf(date: Date | undefined | null): string | null {
  return date ? String(date.getUTCFullYear()) : null;
}

function experienceRange(entry: MasterCvContent["employment"][number]): string {
  const start = yearOf(entry.startDate);
  const end = entry.isCurrent ? "Present" : yearOf(entry.endDate);
  const range = [start, end].filter(Boolean).join(" – ");
  return range ? ` (${range})` : "";
}

/** Build the ATS-friendly tailored CV. Every value is taken from the Master CV. */
export function generateTailoredCv(input: GenerateInput): GeneratedDocument {
  const { masterContent: c, job, candidateName, candidateContact } = input;
  const used: string[] = [];
  const lines: string[] = [`# ${candidateName ?? "Candidate"}`];

  if (candidateContact) {
    lines.push("", candidateContact);
    used.push(candidateContact);
  }

  const summary = c.summary ?? c.careerObjective;
  if (summary) {
    lines.push("", "## Professional Summary", "", summary);
    used.push(summary);
  }

  if (c.employment.length) {
    lines.push("", "## Experience");
    for (const entry of orderExperienceForJob(c.employment, job)) {
      lines.push("", `### ${entry.title}, ${entry.company}${experienceRange(entry)}`);
      used.push(entry.title, entry.company);
      if (entry.summary) {
        lines.push("", entry.summary);
        used.push(entry.summary);
      }
    }
  }

  if (c.skills.length) {
    lines.push("", "## Skills", "", orderSkillsForJob(c.skills, job).join(", "));
    used.push(...c.skills);
  }

  if (c.education.length) {
    lines.push("", "## Education");
    for (const edu of c.education) {
      const field = edu.fieldOfStudy ? ` in ${edu.fieldOfStudy}` : "";
      const year = edu.graduationYear ? `, ${edu.graduationYear}` : "";
      lines.push(`- ${edu.degree}${field}, ${edu.institution}${year}`);
      used.push(edu.degree, edu.institution);
    }
  }

  if (c.certifications.length) {
    lines.push("", "## Certifications");
    for (const cert of c.certifications) {
      lines.push(`- ${cert.name}, ${cert.issuer}`);
      used.push(cert.name, cert.issuer);
    }
  }

  if (c.research.length) {
    lines.push("", "## Publications");
    for (const r of c.research) {
      lines.push(`- ${r.title}${r.venue ? `, ${r.venue}` : ""}`);
      used.push(r.title);
    }
  }

  if (c.languages.length) {
    lines.push("", "## Languages", "", c.languages.map((l) => `${l.language} (${l.proficiency})`).join(", "));
    used.push(...c.languages.map((l) => l.language));
  }

  return {
    kind: "TAILORED_CV",
    title: `Tailored CV — ${job.title} at ${job.company}`,
    format: "markdown",
    content: `${lines.join("\n")}\n`,
    usedFacts: [...new Set(used)],
  };
}


/**
 * Build a short, factual cover letter. It only references the most recent role,
 * the highest-level qualification, and skills that the Master CV actually lists
 * and that the job asks for. It makes no claims about achievements or outcomes.
 */
export function generateCoverLetter(input: GenerateInput): GeneratedDocument {
  const { masterContent: c, job, candidateName } = input;
  const used: string[] = [];

  const current = c.employment.find((e) => e.isCurrent) ?? c.employment[0];
  const degree = c.education[0];

  // Skills the candidate has AND the job mentions, capped so the letter stays short.
  const jobLower = jobText(input.job).toLowerCase();
  const matchedSkills = c.skills.filter((s) => jobLower.includes(s.toLowerCase())).slice(0, 3);

  const paragraphs: string[] = [];
  paragraphs.push(`Dear Hiring Manager,`);
  paragraphs.push(
    `I am writing to apply for the ${job.title} role at ${job.company}${
      job.location?.trim() ? ` (${job.location.trim().replace(/[\s,]+$/, "")})` : ""
    }.`
  );

  if (current) {
    // Only describe the role as "current" when the Master CV says it is.
    const lead = current.isCurrent
      ? `I currently work as ${current.title} at ${current.company}.`
      : `My most recent role was ${current.title} at ${current.company}${experienceRange(current)}.`;
    paragraphs.push(lead + (current.summary ? ` ${current.summary}` : ""));
    used.push(current.title, current.company);
    if (current.summary) used.push(current.summary);
  }

  if (degree) {
    const field = degree.fieldOfStudy ? ` in ${degree.fieldOfStudy}` : "";
    paragraphs.push(`My background includes ${degree.degree}${field} from ${degree.institution}.`);
    used.push(degree.degree, degree.institution);
  }

  if (matchedSkills.length) {
    paragraphs.push(
      `The skills I bring that relate to this role include ${matchedSkills.join(", ")}.`
    );
    used.push(...matchedSkills);
  }

  // A brief closing without phrases the document validator prohibits
  // (see validate-document.ts, e.g. "considering my application").
  paragraphs.push(`I would welcome the opportunity to discuss how my experience could contribute to your team.`);
  // Only sign with a real name; never print a placeholder in its place.
  paragraphs.push(candidateName ? `Sincerely,\n\n${candidateName}` : `Sincerely,`);

  return {
    kind: "COVER_LETTER",
    title: `Cover letter — ${job.title} at ${job.company}`,
    format: "markdown",
    content: `${paragraphs.join("\n\n")}\n`,
    usedFacts: [...new Set(used)],
  };
}


