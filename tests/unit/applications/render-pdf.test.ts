import { describe, expect, it } from "vitest";
import { StandardFonts, PDFDocument } from "pdf-lib";

import { generateCoverLetter, generateTailoredCv, type GenerateInput } from "@/features/applications/generate-documents";
import { renderDocumentPdf, sanitizeForFont } from "@/features/applications/render-pdf";
import type { MasterCvContent } from "@/features/cv-management/schemas";

/** The PDF's text layer (whitespace collapsed) and page count, read with pdf-parse. */
async function pdfText(bytes: Uint8Array): Promise<{ text: string; pages: number }> {
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: new Uint8Array(bytes) });
  try {
    const result = await parser.getText();
    return { text: result.text.replace(/\s+/g, " "), pages: result.total };
  } finally {
    await parser.destroy().catch(() => undefined);
  }
}

const master: MasterCvContent & { summary?: string } = {
  summary: "Polymer chemist with eight years of industrial R&D in bio-based materials.",
  employment: [
    {
      title: "Materials & Chemistry R&D Lead",
      company: "PulPac AB",
      startDate: new Date("2018-01-01"),
      endDate: new Date("2026-07-31"),
      isCurrent: false,
      summary: "Led formulation of bio-based adhesives and wood-bonding dispersions in Göteborg and Borås.",
      technologies: ["FTIR", "DSC"],
    },
    {
      title: "Chemistry Consultant",
      company: "Core Innovation AB",
      startDate: new Date("2017-10-01"),
      endDate: new Date("2017-12-31"),
      isCurrent: false,
      summary: "Provided chemistry consulting.",
    },
  ],
  education: [{ degree: "PhD", fieldOfStudy: "Polymer Technology", institution: "University of Borås", graduationYear: 2020 }],
  skills: ["Polymer chemistry", "Adhesives", "FTIR", "DSC", "Formulation"],
  research: [{ title: "A paper on solvents", type: "publication", venue: "Journal X" }],
  certifications: [],
  languages: [
    { language: "English", proficiency: "fluent" },
    { language: "Swedish", proficiency: "basic" },
  ],
  projects: [],
};

const input: GenerateInput = {
  masterContent: master,
  candidateName: "Jane Doe",
  candidateContact: null,
  job: {
    title: "Adhesive Formulation Scientist",
    company: "Acme Bonding",
    description: "Formulation of bio-based adhesives for wood bonding. FTIR and DSC.",
    requirements: ["Adhesives", "Formulation"],
    location: "Göteborg",
  },
};

describe("renderDocumentPdf", () => {
  it("renders a tailored CV with a selectable text layer and metadata", async () => {
    const doc = generateTailoredCv(input);
    const pdf = await renderDocumentPdf(doc.content, { title: doc.title, author: "Jane Doe" });

    expect(Buffer.from(pdf.bytes.subarray(0, 5)).toString("latin1")).toBe("%PDF-");
    const { text, pages } = await pdfText(pdf.bytes);
    expect(pages).toBe(pdf.pageCount);
    for (const expected of ["Jane Doe", "Professional Summary", "Experience", "Skills", "Education", "Languages", "PulPac AB"]) {
      expect(text).toContain(expected);
    }
    // Swedish letters survive (WinAnsi has them); bold markers never appear.
    expect(text).toContain("Göteborg");
    expect(text).toContain("Borås");
    expect(text).not.toContain("**");

    const loaded = await PDFDocument.load(pdf.bytes);
    expect(loaded.getTitle()).toBe(doc.title);
    expect(loaded.getAuthor()).toBe("Jane Doe");
  });

  it("fits a generated cover letter on one A4 page", async () => {
    const letter = generateCoverLetter(input);
    const pdf = await renderDocumentPdf(letter.content, { title: letter.title });
    expect(pdf.pageCount).toBe(1);
    const { text, pages } = await pdfText(pdf.bytes);
    expect(pages).toBe(1);
    expect(text).toContain("Dear Hiring Manager,");
    expect(text).toContain("Jane Doe");

    const page = (await PDFDocument.load(pdf.bytes)).getPage(0);
    expect(Math.round(page.getWidth())).toBe(595);
    expect(Math.round(page.getHeight())).toBe(842);
  });

  it("fits a 400-word letter on one page", async () => {
    const body = Array.from({ length: 8 }, () => "word ".repeat(50).trim()).join("\n\n");
    const pdf = await renderDocumentPdf(`Dear Hiring Manager,\n\n${body}\n\nSincerely,\n\nJane Doe`, { title: "Letter" });
    expect(pdf.pageCount).toBe(1);
  });

  it("paginates long documents, wraps long words and numbers the pages", async () => {
    const bullets = Array.from({ length: 120 }, (_, i) => `- Achievement number ${i + 1} with enough words to wrap across the line width of an A4 page`).join("\n");
    const markdown = `# Jane Doe\n\n## Experience\n\n${bullets}\n\n${"x".repeat(400)}`;
    const pdf = await renderDocumentPdf(markdown, { title: "Long CV" });
    expect(pdf.pageCount).toBeGreaterThan(1);
    const { text } = await pdfText(pdf.bytes);
    expect(text).toContain("Achievement number 120");
    expect(text).toContain(`Page 1 of ${pdf.pageCount}`);
  });

  it("never throws on characters the standard fonts cannot encode", async () => {
    const markdown = "# Łódź → Kraków 🚀\n\nZürich – “quoted” — naïve 😀 ✓ done\n\n- 中文 bullet";
    const pdf = await renderDocumentPdf(markdown, { title: "Łódź → CV" });
    const { text } = await pdfText(pdf.bytes);
    expect(text).toContain("Lódz -> Kraków");
    expect(text).toContain("Zürich");
    expect(text).toContain("naïve");
    expect(text).toContain("bullet");
    expect((await PDFDocument.load(pdf.bytes)).getTitle()).toBe("Lódz -> CV");
  });
});

describe("sanitizeForFont", () => {
  it("keeps WinAnsi characters, transliterates or drops the rest", async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const supported = new Set(font.getCharacterSet());
    expect(sanitizeForFont("åäö ÅÄÖ é ü ß € – — “” • …", supported)).toBe("åäö ÅÄÖ é ü ß € – — “” • …");
    expect(sanitizeForFont("Łódź", supported)).toBe("Lódz");
    expect(sanitizeForFont("a → b", supported)).toBe("a -> b");
    expect(sanitizeForFont("ok 😀", supported)).toBe("ok ");
    expect(sanitizeForFont("Ő ő", supported)).toBe("O o");
  });
});
