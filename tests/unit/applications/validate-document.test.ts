import { describe, expect, it } from "vitest";

import {
  documentPlainText,
  parseDocumentMarkdown,
  parseInline,
} from "@/features/applications/document-markdown";
import { generateCoverLetter, generateTailoredCv, type GenerateInput } from "@/features/applications/generate-documents";
import {
  factualMismatches,
  findArtefacts,
  findInternalNotes,
  findProhibited,
  masterCvToText,
  validateDocument,
  validateDocumentText,
} from "@/features/applications/validate-document";
import type { MasterCvContent } from "@/features/cv-management/schemas";

// Synthetic master CV from the job-search-agent validator tests (fictitious data).
const SAMPLE_MASTER = `JANE DOE
POLYMER & MATERIALS R&D  |  FUNCTIONAL COATINGS
Gothenburg, Sweden  |  +46 70 000 00 00  |  jane.doe@example.com  |  linkedin.com/in/janedoe  |  ORCID: 0000-0001-2345-678X
PROFESSIONAL EXPERIENCE
PulPac AB — Materials & Chemistry R&D Lead
Gothenburg, Sweden  |  January 2018 – 31 July 2026  |  Full-time
Core Innovation AB — Chemistry Consultant
Sweden  |  October – December 2017
EDUCATION
PhD — Polymer Technology
University of Borås, Sweden  |  Defended January 2020
MSc — Polymer Chemistry
University of Tehran, Iran  |  Completion year tentatively 2013; confirm from certificate
RESEARCH PUBLICATIONS & METRICS
    • Doe, J. (2020). A paper on solvents. Journal X, 1(2), 3–4. DOI: 10.1515/zpch-2018-1299.
    • Doe, J., & Roe, R. (2018). Another paper. Journal Y. DOI: 10.1155/2018/6235165.
`;

const TODAY = new Date("2026-12-07T12:00:00Z");

describe("factualMismatches", () => {
  it("accepts identifiers and years that are in the master CV", () => {
    const ok = "Jane Doe +46 70 000 00 00 jane.doe@example.com 2018 2020 DOI: 10.1515/zpch-2018-1299.";
    expect(factualMismatches(ok, SAMPLE_MASTER, { today: TODAY })).toEqual([]);
  });

  it("flags an unknown e-mail, phone, year, DOI and profile URL", () => {
    const bad = "jane@evil.example +46 70 999 99 99 1999 DOI: 10.9999/fake-1 linkedin.com/in/someoneelse";
    const kinds = new Set(factualMismatches(bad, SAMPLE_MASTER, { today: TODAY }).map((m) => m.kind));
    expect(kinds).toEqual(new Set(["email", "phone", "year", "doi", "url"]));
  });

  it("allows the current year (letter dates)", () => {
    expect(factualMismatches("7 December 2031", SAMPLE_MASTER, { today: new Date("2031-12-07T12:00:00Z") })).toEqual([]);
  });

  it("flags an ORCID iD that is not the candidate's", () => {
    expect(factualMismatches("ORCID 0000-0002-9999-0001", SAMPLE_MASTER, { today: TODAY })).toEqual([
      { kind: "orcid", value: "0000-0002-9999-0001" },
    ]);
  });

  it("ignores a sentence-final full stop after an e-mail address", () => {
    expect(factualMismatches("Write to jane.doe@example.com.", SAMPLE_MASTER, { today: TODAY })).toEqual([]);
  });

  it("allows facts quoted from the job itself", () => {
    expect(
      factualMismatches("I am applying for the Graduate Programme 2028.", SAMPLE_MASTER, {
        today: TODAY,
        allowedText: "Graduate Programme 2028",
      })
    ).toEqual([]);
  });
});

describe("detectors", () => {
  it("finds prohibited phrases case-insensitively, including curly apostrophes", () => {
    expect(findProhibited("I am the IDEAL candidate")).toEqual(["ideal candidate"]);
    expect(findProhibited("In today’s rapidly evolving landscape")).toEqual(["In today's rapidly evolving landscape"]);
  });

  it("finds markup artefacts", () => {
    expect(findArtefacts("Materials R&D; lead **bold**")).toEqual(["R&D;", "**"]);
    expect(findArtefacts("Research &amp; Development")).toEqual(["&amp;"]);
    expect(findArtefacts("Materials R&D lead")).toEqual([]);
  });

  it("finds editor notes copied from the master CV", () => {
    expect(findInternalNotes("verify jurisdiction-level status before external use")).toEqual([
      "before external use",
      "verify (?:exact|jurisdiction|application)",
    ]);
  });
});

describe("validateDocumentText", () => {
  it("fails a document with a prohibited phrase and an invented phone number", () => {
    const result = validateDocumentText({
      text: "Jane Doe, +46 70 123 45 67. I am the perfect fit for this role.",
      kind: "COVER_LETTER",
      masterText: SAMPLE_MASTER,
      today: TODAY,
    });
    expect(result.ok).toBe(false);
    expect(result.errors).toEqual([
      "Phone number not in your Master CV: +46 70 123 45 67",
      'Prohibited phrase: "perfect fit"',
    ]);
  });

  it("warns (does not fail) on editor notes and long cover letters", () => {
    const long = `${"word ".repeat(420)}status needs checking`;
    const result = validateDocumentText({ text: long, kind: "COVER_LETTER", masterText: SAMPLE_MASTER, today: TODAY });
    expect(result.ok).toBe(true);
    expect(result.warnings.join("\n")).toMatch(/423 words/);
    expect(result.warnings.join("\n")).toMatch(/Editor note/);
  });

  it("skips the fact check with a warning when there is no Master CV", () => {
    const result = validateDocumentText({ text: "Born 1999.", kind: "TAILORED_CV", masterText: null, today: TODAY });
    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual(["No Master CV to check facts against."]);
  });
});

describe("validateDocument (Markdown)", () => {
  it("checks the rendered text: bold markers are not artefacts, a stray ** is", () => {
    const clean = validateDocument({ content: "# Jane Doe\n\n**Polymer** chemist", kind: "TAILORED_CV", masterText: SAMPLE_MASTER, today: TODAY });
    expect(clean.ok).toBe(true);
    const stray = validateDocument({ content: "# Jane Doe\n\nPolymer ** chemist", kind: "TAILORED_CV", masterText: SAMPLE_MASTER, today: TODAY });
    expect(stray.errors).toEqual(['Markup artefact in the text: "**"']);
  });
});

describe("document markdown", () => {
  it("parses headings, bullets, lines and paragraph gaps", () => {
    const blocks = parseDocumentMarkdown("# Name\n\nline one\nline two\n\n- item\n## Skills");
    expect(blocks.map((b) => b.type)).toEqual(["heading", "line", "line", "bullet", "heading"]);
    expect(blocks[2]).toMatchObject({ type: "line", gapBefore: false });
    expect(blocks[3]).toMatchObject({ type: "bullet", gapBefore: true });
  });

  it("splits bold spans and keeps an unmatched marker literal", () => {
    expect(parseInline("a **b** c")).toEqual([
      { text: "a ", bold: false },
      { text: "b", bold: true },
      { text: " c", bold: false },
    ]);
    expect(parseInline("a ** b")).toEqual([{ text: "a ** b", bold: false }]);
  });

  it("renders plain text with bullets", () => {
    expect(documentPlainText("# Name\n\n- one\n- two")).toBe("Name\n• one\n• two");
  });
});

describe("generated documents pass the validator against their own Master CV", () => {
  const master: MasterCvContent & { summary?: string } = {
    summary: "Polymer chemist with industrial R&D experience.",
    employment: [
      {
        title: "Materials & Chemistry R&D Lead",
        company: "PulPac AB",
        startDate: new Date("2018-01-01"),
        endDate: new Date("2026-07-31"),
        isCurrent: false,
        summary: "Developed bio-based coatings & dispersions.",
        technologies: ["FTIR", "DSC"],
      },
    ],
    education: [{ degree: "PhD", fieldOfStudy: "Polymer Technology", institution: "University of Borås", graduationYear: 2020 }],
    skills: ["Polymer chemistry", "FTIR", "Formulation"],
    research: [{ title: "A paper on solvents", type: "publication", venue: "Journal X", date: new Date("2020-03-01") }],
    certifications: [],
    languages: [{ language: "English", proficiency: "fluent" }],
    projects: [],
  };
  const input: GenerateInput = {
    masterContent: master,
    candidateName: "Jane Doe",
    candidateContact: null,
    job: {
      title: "Formulation Scientist",
      company: "Acme Coatings",
      description: "Formulation of polymer chemistry products. FTIR characterisation.",
      requirements: ["Formulation"],
      location: "Gothenburg",
    },
  };
  const masterText = masterCvToText(master);

  it("tailored CV", () => {
    const doc = generateTailoredCv(input);
    expect(validateDocument({ content: doc.content, kind: doc.kind, masterText, today: TODAY })).toEqual({
      ok: true,
      errors: [],
      warnings: [],
    });
  });

  it("cover letter", () => {
    const doc = generateCoverLetter(input);
    expect(doc.content).not.toMatch(/considering my application/i);
    expect(validateDocument({ content: doc.content, kind: doc.kind, masterText, today: TODAY })).toEqual({
      ok: true,
      errors: [],
      warnings: [],
    });
  });
});

describe("masterCvToText", () => {
  it("collects strings, numbers and dates from nested content", () => {
    const text = masterCvToText({ a: "x", b: [{ c: 2020, d: new Date("2019-05-01T00:00:00Z") }], e: null, f: true });
    expect(text.split("\n")).toEqual(["x", "2020", "2019-05-01T00:00:00.000Z"]);
  });
});
