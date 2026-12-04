import { z } from "zod";

/** Canonical master professional profile — the single source of truth. */
export const masterCvContentSchema = z.object({
  careerObjective: z.string().optional().describe("Candidate's professional objective."),
  preferences: z
    .object({
      desiredLocations: z.array(z.string()).optional(),
      desiredEmploymentTypes: z
        .array(
          z.enum(["FULL_TIME", "PART_TIME", "CONTRACT", "INTERNSHIP", "APPRENTICESHIP", "TEMPORARY", "OTHER"])
        )
        .optional(),
      desiredSalaryMin: z.number().int().nonnegative().optional(),
      desiredSalaryMax: z.number().int().nonnegative().optional(),
      desiredCurrency: z.string().optional(),
      remotePreference: z.enum(["remote", "hybrid", "onsite", "any"]).optional(),
    })
    .optional(),
  education: z
    .array(
      z.object({
        degree: z.string().min(1).describe("Degree name."),
        fieldOfStudy: z.string().optional().describe("Field or major."),
        institution: z.string().min(1).describe("Granting institution."),
        graduationYear: z.coerce.number().int().nonnegative().optional(),
      })
    )
    .describe("Formal education and qualifications."),
  employment: z
    .array(
      z.object({
        id: z.string().optional().describe("Stable internal id for diff/merge."),
        title: z.string().min(1).describe("Job title."),
        company: z.string().min(1).describe("Company name."),
        startDate: z.coerce.date().optional().describe("Employment start."),
        endDate: z.coerce.date().optional().describe("Employment end (null = current)."),
        isCurrent: z.boolean().default(false).describe("Whether this is the current job."),
        summary: z.string().optional().describe("Key responsibilities and achievements."),
        technologies: z.array(z.string().min(1)).optional().describe("Tools, languages, frameworks used."),
      })
    )
    .describe("Professional work experience."),
  skills: z.array(z.string().min(1)).describe("Core competencies and technologies."),
  research: z
    .array(
      z.object({
        id: z.string().optional(),
        title: z.string().min(1).describe("Publication or research title."),
        type: z.enum(["publication", "patent", "paper", "poster"]).default("publication"),
        venue: z.string().optional().describe("Journal, conference, or patent office."),
        date: z.coerce.date().optional(),
        summary: z.string().optional().describe("Key contribution or finding."),
      })
    )
    .describe("Publications, patents, and research output."),
  certifications: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string().min(1).describe("Certification or license name."),
        issuer: z.string().min(1).describe("Issuing organization."),
        dateObtained: z.coerce.date().optional(),
        expirationDate: z.coerce.date().optional(),
        credentialId: z.string().optional(),
      })
    )
    .describe("Professional certifications and licenses."),
  languages: z
    .array(
      z.object({
        language: z.string().min(1).describe("Language name."),
        proficiency: z.enum(["native", "fluent", "conversational", "basic"]).default("conversational"),
      })
    )
    .describe("Known languages and proficiency levels."),
  projects: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string().min(1).describe("Project name."),
        role: z.string().min(1).describe("Candidate's role."),
        description: z.string().optional().describe("Key activities and outcomes."),
        technologies: z.array(z.string().min(1)).optional(),
        startDate: z.coerce.date().optional(),
        endDate: z.coerce.date().optional(),
      })
    )
    .describe("Significant projects."),
});

export type MasterCvContent = z.infer<typeof masterCvContentSchema>;

/** Output of AI-powered CV extraction from a PDF or DOCX file. */
export const cvExtractionSchema = z.object({
  personalInfo: z.object({
    fullName: z.string().min(1).optional(),
    email: z.string().email().optional(),
    phone: z.string().optional(),
    location: z.string().optional(),
    linkedinUrl: z.string().url().optional(),
    portfolioUrl: z.string().url().optional(),
  }),
  skills: z.array(z.string().min(1)).describe("Skills evidenced in the document."),
  experience: z
    .array(
      z.object({
        title: z.string().min(1).describe("Job title held."),
        company: z.string().min(1).describe("Company name."),
        startDate: z.coerce.date().optional().describe("Employment start."),
        endDate: z.coerce.date().optional().describe("Employment end."),
        isCurrent: z.boolean().default(false).describe("Whether currently held."),
        keyResponsibilitiesAndAchievements: z.string().optional(),
      })
    )
    .describe("Work history entries."),
  education: z
    .array(
      z.object({
        degree: z.string().min(1).describe("Degree name."),
        fieldOfStudy: z.string().optional().describe("Field or major."),
        institution: z.string().min(1).describe("Granting institution."),
        graduationYear: z.coerce.number().int().nonnegative().optional(),
      })
    )
    .describe("Formal education entries."),
  certifications: z.array(z.string().min(1)).optional().describe("Certifications or licenses mentioned."),
  publications: z.array(z.string().min(1)).optional().describe("Publications, papers, or patents mentioned."),
});

export type CvExtraction = z.infer<typeof cvExtractionSchema>;

/** AI-assisted tailoring of a CV for a specific job description. */
export const cvTailoringSchema = z.object({
  adjustments: z.array(z.string().min(1)).describe("Human-readable adjustments applied."),
  emphasizeSkills: z.array(z.string().min(1)).describe("Skills to highlight for this job."),
  deEmphasizeSkills: z.array(z.string().min(1)).optional().describe("Skills to downplay for this job."),
  reorderExperience: z.array(z.string()).optional().describe("New order of experience entry ids."),
  contentChanges: z.object({
    add: z.array(z.string()).describe("New content snippets to insert."),
    remove: z.array(z.string()).describe("Content identifiers to remove."),
    modify: z.array(
      z.object({
        id: z.string().describe("Content identifier being modified."),
        changes: z.string().describe("Description of the modification."),
      })
    ).optional(),
  }),
});

export type CvTailoring = z.infer<typeof cvTailoringSchema>;

/** Output of AI-powered cover letter generation. */
export const coverLetterSchema = z.object({
  salutation: z.string().min(1).describe("Addressed to the hiring manager or company."),
  introduction: z.string().min(1).describe("Opening paragraph — interest in the role and company."),
  bodyParagraphs: z.array(z.string().min(1)).describe("2-3 paragraphs linking candidate experience to job requirements."),
  closing: z.string().min(1).describe("Closing paragraph with call to action."),
  complimentaryClose: z.string().min(1).describe("e.g. \"Sincerely,\""),
  candidateName: z.string().min(1).describe("Candidate name, signed at the bottom."),
});

export type CoverLetter = z.infer<typeof coverLetterSchema>;

/** Preview of a generated CV version before approval. */
export const cvPreviewSchema = z.object({
  version: z.number().int().nonnegative().describe("CV version number."),
  title: z.string().describe("CV document title."),
  content: z.string().describe("Generated CV body in markdown."),
  generatedAt: z.date().describe("When this version was generated."),
  changesFromMaster: z.array(z.string()).describe("Key differences from the master CV."),
  approved: z.boolean().default(false).describe("Whether the user has approved this version."),
});

export type CvPreview = z.infer<typeof cvPreviewSchema>;

/** Input for creating a new CV version (tailored or exported). */
export const createCvVersionSchema = z.object({
  workspaceId: z.string().describe("Workspace owning the CV."),
  masterCvId: z.string().describe("The master CV being tailored/exported."),
  kind: z.enum(["TAILOR", "EXPORT"]).describe("Whether this is a job-tailored version or a direct export."),
  jobId: z.string().optional().describe("If tailoring, the target job listing id."),
  title: z.string().describe("Human-readable title for this version."),
  changesJson: z.array(z.string()).optional().default([]).describe("List of changes relative to master."),
  approvalRequired: z.boolean().default(true).describe("Whether this version needs user approval before becoming current."),
});

export type CreateCvVersionInput = z.infer<typeof createCvVersionSchema>;
