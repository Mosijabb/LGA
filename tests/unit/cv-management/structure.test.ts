import { describe, expect, it } from "vitest";

import { structureCvText } from "@/features/cv-management/structure";

// Text as extracted from tests/fixtures/cv/cv.docx (real fixture content).
const FIXTURE_TEXT = [
  "Jane Q. Example",
  "jane@example.com | +44 20 7946 0000",
  "",
  "Professional Summary",
  "Research engineer with eight years of experience in data platforms.",
  "",
  "Experience",
  "Senior Engineer, Acme Research (2019 - 2024)",
  "Led a team of five engineers building ingestion pipelines.",
  "",
  "Skills",
  "Category | Technologies",
  "Languages | Python, TypeScript",
  "Data | PostgreSQL, Kafka",
  "",
  "Education",
  "MSc Computer Science, Example University",
].join("\n");

describe("structureCvText", () => {
  it("extracts the candidate name and summary from the source text", () => {
    const { content, markdown } = structureCvText(FIXTURE_TEXT);
    expect(content.summary).toBe("Research engineer with eight years of experience in data platforms.");
    expect(markdown.startsWith("# Jane Q. Example")).toBe(true);
  });

  it("parses experience with title, company and year range copied verbatim", () => {
    const { content } = structureCvText(FIXTURE_TEXT);
    expect(content.employment).toHaveLength(1);
    expect(content.employment[0]).toMatchObject({
      title: "Senior Engineer",
      company: "Acme Research",
      isCurrent: false,
      summary: "Led a team of five engineers building ingestion pipelines.",
    });
    expect(content.employment[0]?.startDate?.getUTCFullYear()).toBe(2019);
    expect(content.employment[0]?.endDate?.getUTCFullYear()).toBe(2024);
  });

  it("parses education into degree, field and institution without duplicating the field", () => {
    const { content } = structureCvText(FIXTURE_TEXT);
    expect(content.education).toEqual([
      { degree: "MSc", fieldOfStudy: "Computer Science", institution: "Example University", graduationYear: undefined },
    ]);
  });

  it("extracts only real skill items and drops table-header labels", () => {
    const { content } = structureCvText(FIXTURE_TEXT);
    expect(content.skills).toEqual(["Python", "TypeScript", "PostgreSQL", "Kafka"]);
    expect(content.skills).not.toContain("Technologies");
    expect(content.skills).not.toContain("Category");
  });

  it("never invents sections that are absent from the source", () => {
    const { content } = structureCvText(FIXTURE_TEXT);
    expect(content.research).toEqual([]);
    expect(content.certifications).toEqual([]);
    expect(content.languages).toEqual([]);
    expect(content.projects).toEqual([]);
    expect(content.unparsed).toBeUndefined();
  });

  it("marks an experience entry as current when the source says present", () => {
    const text = ["Ada Lovelace", "", "Experience", "Analyst, Engine Co (2021 - Present)", "Writes notes."].join("\n");
    const { content } = structureCvText(text);
    expect(content.employment[0]).toMatchObject({ title: "Analyst", company: "Engine Co", isCurrent: true });
    expect(content.employment[0]?.endDate).toBeUndefined();
  });

  it("keeps lines it cannot structure under unparsed instead of dropping them", () => {
    const text = ["Bob Builder", "", "Certifications", "Some free-form note with no separator"].join("\n");
    const { content } = structureCvText(text);
    expect(content.certifications).toEqual([]);
    expect(content.unparsed).toEqual(["certifications: Some free-form note with no separator"]);
  });

  it("is deterministic for identical input", () => {
    const a = structureCvText(FIXTURE_TEXT);
    const b = structureCvText(FIXTURE_TEXT);
    expect(a.markdown).toBe(b.markdown);
    expect(a.content).toEqual(b.content);
  });

  it("returns an empty-safe structure for text with no recognized headings", () => {
    const { content, recognizedSections } = structureCvText("Just a paragraph of text.");
    expect(recognizedSections).toEqual([]);
    expect(content.employment).toEqual([]);
    expect(content.skills).toEqual([]);
  });
});

