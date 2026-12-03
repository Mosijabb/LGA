/**
 * AI-assisted job intelligence: Zod schemas and response descriptors.
 *
 * These schemas are validated after the provider returns JSON output, so a
 * malformed or contract-changing response surfaces as a typed error rather than
 * silently corrupt data. Domain prompts belong in `src/features/**`, never in
 * `src/lib/openrouter`.
 *
 * Model calls should use `executeStructured` (src/lib/ai/execute) which handles
 * model resolution (runtime > agent > workspace > platform), auth, limits,
 * retries, timeouts, and cost recording — all server-side, with the API key
 * never exposed to the browser.
 */
import { z } from "zod";

/** Extraction of structured fields from a job posting, without inventing facts. */
export const jobAnalysisSchema = z.object({
  title: z.string().min(1).describe("Job title as stated."),
  company: z.string().optional().describe("Hiring company, if stated."),
  location: z.string().optional().describe("Job location, if stated."),
  employmentType: z.enum(["FULL_TIME", "PART_TIME", "CONTRACT", "INTERNSHIP", "APPRENTICESHIP", "TEMPORARY", "OTHER"]).optional(),
  seniority: z.enum(["intern", "junior", "mid", "senior", "lead", "principal", "head", "unknown"]).optional(),
  skills: z.array(z.string().min(1)).describe("Explicitly listed or clearly implied skills."),
  requirements: z.array(z.string().min(1)).describe("Explicit candidate requirements."),
  responsibilities: z.array(z.string().min(1)).describe("Key job responsibilities."),
  salaryMin: z.number().int().nonnegative().optional(),
  salaryMax: z.number().int().nonnegative().optional(),
  currency: z.string().optional(),
  remotePreference: z.enum(["remote", "hybrid", "onsite", "any"]).optional(),
  visaSponsorship: z.boolean().optional(),
  experienceRequired: z.string().optional(),
  educationRequired: z.string().optional(),
});

export type JobAnalysis = z.infer<typeof jobAnalysisSchema>;

/** Extraction of skills and qualifications from a candidate profile, without inventing facts. */
export const candidateExtractionSchema = z.object({
  skills: z.array(z.string().min(1)).describe("Skills evidenced in the profile."),
  experience: z
    .array(
      z.object({
        title: z.string().min(1).describe("Job title held."),
        years: z.number().nonnegative().optional().describe("Years in that role."),
      })
    )
    .describe("Work history entries."),
  education: z
    .array(
      z.object({
        degree: z.string().min(1).describe("Degree or qualification."),
        field: z.string().optional().describe("Field of study."),
      })
    )
    .describe("Education entries."),
  seniority: z.enum(["intern", "junior", "mid", "senior", "lead", "principal", "head", "unknown"]).optional(),
  certifications: z.array(z.string().min(1)).optional(),
});

export type CandidateExtraction = z.infer<typeof candidateExtractionSchema>;

/** AI-assisted comparison of a candidate against a job, with matched/missing. */
export const jobComparisonSchema = z.object({
  score: z.number().min(0).max(100).describe("Semantic fit score 0-100."),
  band: z.enum(["STRONG", "GOOD", "POSSIBLE", "POOR"]).describe("Fit band."),
  matchedQualifications: z.array(z.string().min(1)).describe("Job requirements the candidate clearly meets."),
  missingQualifications: z.array(z.string().min(1)).describe("Job requirements not evidenced in candidate profile."),
  concerns: z.array(z.string().min(1)).describe("Risks or gaps to verify."),
  strengths: z.array(z.string().min(1)).describe("Clear candidate strengths."),
  reasoning: z.string().min(1).describe("Plain-language explanation of the score."),
});

export type JobComparison = z.infer<typeof jobComparisonSchema>;

/** Explainable ranking of a candidate against a job. */
export const candidateRankingSchema = z.object({
  jobId: z.string().describe("The job being ranked against."),
  candidateId: z.string().optional().describe("Candidate identity, when available."),
  score: z.number().min(0).max(100).describe("Overall fit score 0-100."),
  reasons: z.array(z.string().min(1)).describe("Prioritized reasons for the rank."),
  matched: z.array(z.string().min(1)).describe("Qualifications the candidate meets."),
  missing: z.array(z.string().min(1)).describe("Qualifications the candidate lacks."),
  concerns: z.array(z.string().min(1)).describe("Application concerns/risks."),
});

export type CandidateRanking = z.infer<typeof candidateRankingSchema>;

/** A minimal profile snapshot for matching / intelligence purposes. */
export const candidateProfileSummarySchema = z.object({
  id: z.string().describe("Candidate workspace-scoped ID."),
  skills: z.array(z.string().min(1)).describe("Normalized skills."),
  seniority: z.enum(["intern", "junior", "mid", "senior", "lead", "principal", "head", "unknown"]).describe("Candidate seniority."),
  experienceYears: z.number().nonnegative().optional().describe("Total years of experience."),
});

export type CandidateProfileSummary = z.infer<typeof candidateProfileSummarySchema>;
