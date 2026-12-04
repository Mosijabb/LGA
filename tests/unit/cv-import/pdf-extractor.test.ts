import { describe, expect, it } from "vitest";

import { extractPdfText } from "@/features/cv-management/import/pdf-extractor";
import type { ExtractionOutcome } from "@/features/cv-management/import/constants";

import { fixture } from "./helpers";

function expectText(outcome: ExtractionOutcome) {
  if (outcome.kind !== "text") throw new Error(`expected text outcome, got ${outcome.kind}`);
  return outcome;
}

describe("extractPdfText (real PDF fixtures)", () => {
  it("extracts text from a valid multi-page PDF in reading order (#8)", async () => {
    const outcome = expectText(await extractPdfText(fixture("multipage.pdf")));
    expect(outcome.pageCount).toBe(2);
    expect(outcome.parser).toBe("pdf-parse@2");
    expect(outcome.meta.characterCount).toBe(outcome.text.length);
    expect(outcome.meta.wordCount).toBeGreaterThan(40);

    // Page 1 content precedes page 2 content.
    const name = outcome.text.indexOf("Jane Q. Example");
    const experience = outcome.text.indexOf("Senior Engineer, Acme Research");
    const education = outcome.text.indexOf("MSc Computer Science");
    const skills = outcome.text.indexOf("PostgreSQL, TypeScript");
    expect(name).toBeGreaterThanOrEqual(0);
    expect(experience).toBeGreaterThan(name);
    expect(education).toBeGreaterThan(experience);
    expect(skills).toBeGreaterThan(education);

    // Line boundaries survive and page markers do not leak in.
    expect(outcome.text).toContain("\n");
    expect(outcome.text).not.toMatch(/-- \d+ of \d+ --/);
  });

  it("treats a blank PDF as empty, not as a successful extraction (#9)", async () => {
    const outcome = await extractPdfText(fixture("empty.pdf"));
    expect(outcome).toMatchObject({ kind: "failed", code: "EMPTY_DOCUMENT", retryable: false });
  });

  it("detects a scanned image-only PDF as OCR_REQUIRED (#10)", async () => {
    const outcome = await extractPdfText(fixture("scanned.pdf"));
    expect(outcome.kind).toBe("ocr_required");
    if (outcome.kind === "ocr_required") {
      expect(outcome.pageCount).toBe(2);
      expect(outcome.meta.hasImages).toBe(true);
      expect(outcome.meta.characterCount).toBeLessThan(50);
    }
  });

  it("handles a malformed PDF without throwing (#11)", async () => {
    const garbage = Buffer.from("%PDF-1.4\nthis is not a real pdf body");
    expect(await extractPdfText(garbage)).toMatchObject({
      kind: "failed",
      code: "PDF_INVALID",
      retryable: false,
    });

    const truncated = fixture("multipage.pdf").subarray(0, 300);
    expect((await extractPdfText(truncated)).kind).toBe("failed");
  });

  it("reports a password-protected PDF as encrypted, not retryable (#12)", async () => {
    const outcome = await extractPdfText(fixture("encrypted.pdf"));
    expect(outcome).toMatchObject({ kind: "failed", code: "PDF_ENCRYPTED", retryable: false });
  });

  it("limits pages read and records a warning", async () => {
    const outcome = expectText(await extractPdfText(fixture("multipage.pdf"), { maxPages: 1 }));
    expect(outcome.text).toContain("Senior Engineer");
    expect(outcome.text).not.toContain("MSc Computer Science");
    expect(outcome.meta.warnings.join(" ")).toMatch(/first 1 of 2 pages/);
  });

  it("does not mutate or consume the caller's buffer", async () => {
    const bytes = fixture("multipage.pdf");
    const copy = Buffer.from(bytes);
    expectText(await extractPdfText(bytes));
    expect(bytes.equals(copy)).toBe(true);
    expectText(await extractPdfText(bytes));
  });
});
