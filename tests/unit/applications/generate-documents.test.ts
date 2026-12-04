import { describe, expect, it } from "vitest";

import {
  generateCoverLetter,
  generateTailoredCv,
  orderExperienceForJob,
  orderSkillsForJob,
  type GenerateInput,
  type JobForDocuments,
} from "@/features/applications/generate-documents";
import type { MasterCvContent } from "@/features/cv-management/schemas";

const master: MasterCvContent & { summary?: string } = {
  summary: "Research engineer focused on data platforms.",
  employment: [
    {
      title: "Senior Engineer",
      company: "Acme Research",
      startDate: new Date("2019-01-01"),
      endDate: new Date("2024-12-31"),
      isCurrent: false,
      summary: "Built ingestion pipelines in Python.",
      technologies: ["Python", "Kafka"],
    },
    {
      title: "Data Analyst",
      company: "Beta Labs",
      startDate: new Date("2015-01-01"),
      endDate: new Date("2018-12-31"),
      isCurrent: false,
      summary: "Reporting and dashboards.",
      technologies: ["Excel"],
    },
  ],
  education: [{ degree: "MSc", fieldOfStudy: "Computer Science", institution: "Example University" }],
  skills: ["Kafka", "Excel", "Python", "Rust"],
  research: [{ title: "Streaming ingestion at scale", type: "publication" }],
  certifications: [],
  languages: [],
  projects: [],
};

const job: JobForDocuments = {
  title: "Data Platform Engineer",
  company: "Globex",
  description: "Build ingestion pipelines with Python and Kafka. Work on PostgreSQL data platforms.",
  requirements: ["Python", "Kafka"],
  location: "Remote",
};

const input: GenerateInput = {
  masterContent: master,
  candidateName: "Jane Q. Example",
  candidateContact: "jane@example.com",
  job,
};

describe("orderSkillsForJob", () => {
  it("moves job-relevant skills first without adding any skill", () => {
    const ordered = orderSkillsForJob(master.skills, job);
    expect([...ordered].sort()).toEqual([...master.skills].sort());
    expect(ordered.indexOf("Python")).toBeLessThan(ordered.indexOf("Rust"));
    expect(ordered.indexOf("Kafka")).toBeLessThan(ordered.indexOf("Rust"));
  });
});

describe("orderExperienceForJob", () => {
  it("ranks the most job-relevant role first and never edits entries", () => {
    const ordered = orderExperienceForJob(master.employment, job);
    expect(ordered[0]?.company).toBe("Acme Research");
    expect(ordered[0]).toEqual(master.employment[0]);
  });
});

describe("generateTailoredCv", () => {
  it("uses only skills present in the Master CV", () => {
    const doc = generateTailoredCv(input);
    expect(doc.kind).toBe("TAILORED_CV");
    for (const skill of ["Kafka", "Excel", "Python", "Rust"]) {
      expect(doc.content).toContain(skill);
    }
  });

  it("never introduces employers, degrees or dates that are not in the Master CV", () => {
    const doc = generateTailoredCv(input);
    expect(doc.content).toContain("Acme Research");
    expect(doc.content).toContain("Beta Labs");
    expect(doc.content).toContain("MSc in Computer Science, Example University");
    expect(doc.content).toContain("(2019 – 2024)");
    expect(doc.content).not.toMatch(/PhD|Stanford|Google|Microsoft|2010|2030/);
  });

  it("records every Master CV value it wrote as an auditable fact", () => {
    const doc = generateTailoredCv(input);
    expect(doc.usedFacts).toEqual(expect.arrayContaining(["Acme Research", "Senior Engineer", "Kafka"]));
  });

  it("is deterministic for identical input", () => {
    expect(generateTailoredCv(input).content).toBe(generateTailoredCv(input).content);
  });
});

describe("generateCoverLetter", () => {
  it("addresses the role and company and references only Master CV facts", () => {
    const doc = generateCoverLetter(input);
    expect(doc.kind).toBe("COVER_LETTER");
    expect(doc.content).toContain("Data Platform Engineer role at Globex (Remote)");
    expect(doc.content).toContain("Acme Research");
    expect(doc.content).toContain("MSc in Computer Science from Example University");
    expect(doc.content).not.toMatch(/Stanford|Google|PhD|years of experience/);
  });

  it("mentions only skills that the Master CV lists and the job asks for", () => {
    const doc = generateCoverLetter(input);
    expect(doc.content).toMatch(/Python/);
    expect(doc.content).toMatch(/Kafka/);
    expect(doc.content).not.toMatch(/Rust/);
  });

  it("only says 'currently' for a role the Master CV marks as current", () => {
    const past = generateCoverLetter(input);
    expect(past.content).toContain("My most recent role was Senior Engineer at Acme Research");
    expect(past.content).not.toContain("I currently work as");

    const present: GenerateInput = {
      ...input,
      masterContent: {
        ...master,
        employment: [{ ...master.employment[0]!, isCurrent: true, endDate: undefined }],
      },
    };
    expect(generateCoverLetter(present).content).toContain("I currently work as Senior Engineer at Acme Research.");
  });

  it("omits sections it has no facts for instead of inventing them", () => {
    const sparse: GenerateInput = {
      ...input,
      masterContent: { ...master, employment: [], education: [], skills: [] },
    };
    const doc = generateCoverLetter(sparse);
    expect(doc.content).not.toMatch(/I currently work as/);
    expect(doc.content).not.toMatch(/My background includes/);
    expect(doc.content).not.toMatch(/skills I bring/);
  });
});

