import { describe, expect, it } from "vitest";

import { safeFilename } from "@/features/applications/document-filename";

describe("safeFilename", () => {
  it("builds a lowercase ASCII name with the version suffix", () => {
    expect(safeFilename("Tailored CV \u2014 Data Engineer at Acme", 2)).toBe("tailored-cv-data-engineer-at-acme-v2.md");
  });

  it("never produces path separators or quotes", () => {
    const name = safeFilename('../../etc/passwd "x"', 1);
    expect(name).not.toMatch(/[\/\\"]/);
    expect(name.endsWith("-v1.md")).toBe(true);
  });

  it("falls back to a generic name when the title has no usable characters", () => {
    expect(safeFilename("\u2014\u2014", 3)).toBe("document-v3.md");
  });

  it("caps the base length so filenames stay portable", () => {
    const name = safeFilename("a".repeat(300), 1);
    expect(name.length).toBeLessThanOrEqual(80 + "-v1.md".length);
  });
});
