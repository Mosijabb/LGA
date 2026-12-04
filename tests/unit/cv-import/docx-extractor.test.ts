import { describe, expect, it } from "vitest";

import { extractDocxText, htmlToStructuredText } from "@/features/cv-management/import/docx-extractor";
import { normalizeExtractedText } from "@/features/cv-management/import/text-normalize";
import type { ExtractionOutcome } from "@/features/cv-management/import/constants";

import { buildZip, fixture } from "./helpers";

function expectText(outcome: ExtractionOutcome) {
  if (outcome.kind !== "text") throw new Error(`expected text outcome, got ${outcome.kind}`);
  return outcome;
}

describe("extractDocxText (real DOCX fixtures)", () => {
  it("extracts headings and paragraphs with structure (#13)", async () => {
    const outcome = expectText(await extractDocxText(fixture("cv.docx")));
    expect(outcome.parser).toBe("mammoth@1");
    expect(outcome.pageCount).toBeNull();
    expect(outcome.text).toContain("# Jane Q. Example");
    expect(outcome.text).toContain("## Professional Summary");
    expect(outcome.text).toContain("## Experience");
    expect(outcome.text).toContain("Led a team of five engineers building ingestion pipelines.");
    // Section order is preserved.
    expect(outcome.text.indexOf("## Experience")).toBeLessThan(outcome.text.indexOf("## Education"));
  });

  it("extracts table content one row per line (#14)", async () => {
    const outcome = expectText(await extractDocxText(fixture("cv.docx")));
    expect(outcome.text).toContain("Category | Technologies");
    expect(outcome.text).toContain("Languages | Python, TypeScript");
    expect(outcome.text).toContain("Data | PostgreSQL, Kafka");
  });

  it("handles malformed DOCX files without throwing (#15)", async () => {
    const notZip = await extractDocxText(Buffer.from("PK\u0003\u0004 definitely not a zip"));
    expect(notZip).toMatchObject({ kind: "failed", code: "DOCX_INVALID", retryable: false });

    const wrongZip = await extractDocxText(buildZip([{ name: "a.txt", data: Buffer.from("hi") }]));
    expect(wrongZip).toMatchObject({ kind: "failed", code: "DOCX_INVALID" });

    // Has the required part names but the XML is garbage.
    const brokenXml = buildZip([
      { name: "[Content_Types].xml", data: Buffer.from("not xml") },
      { name: "word/document.xml", data: Buffer.from("not xml either") },
    ]);
    expect((await extractDocxText(brokenXml)).kind).toBe("failed");
  });

  it("refuses an archive that declares an unsafe uncompressed size", async () => {
    const bomb = buildZip([
      { name: "[Content_Types].xml", data: Buffer.from("<x/>") },
      { name: "word/document.xml", data: Buffer.from("<x/>"), declaredSize: 900 * 1024 * 1024 },
    ]);
    expect(await extractDocxText(bomb)).toMatchObject({
      kind: "failed",
      code: "DOCX_TOO_LARGE",
      retryable: false,
    });
  });

  it("treats a document with no text as empty", async () => {
    expect(await extractDocxText(fixture("empty.docx"))).toMatchObject({
      kind: "failed",
      code: "EMPTY_DOCUMENT",
    });
  });
});

describe("htmlToStructuredText", () => {
  it("handles lists, entities, and nested markup", () => {
    const text = htmlToStructuredText(
      "<h2>Skills</h2><ul><li>R &amp; D</li><li><strong>Go</strong></li></ul><p>A &lt;b&gt; &#65;</p>"
    );
    expect(text).toBe("## Skills\n\n- R & D\n- Go\n\nA <b> A");
  });
});

describe("normalizeExtractedText", () => {
  it("removes NUL bytes and lone surrogates that PostgreSQL cannot store", () => {
    const { text } = normalizeExtractedText("ab\u0000c\uD800d\r\n\r\n\r\n\r\ne", 1000);
    expect(text).not.toContain("\u0000");
    expect(text).not.toMatch(/[\uD800-\uDFFF]/);
    expect(text).toBe("abc\uFFFDd\n\ne");
  });

  it("truncates at the limit and reports it", () => {
    const result = normalizeExtractedText("x".repeat(100), 10);
    expect(result.text).toHaveLength(10);
    expect(result.truncated).toBe(true);
  });
});
