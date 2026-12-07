import { describe, expect, it } from "vitest";

import { hasStructuredContent, readMasterCvContent } from "@/app/(app)/cv/master-cv-summary";

describe("readMasterCvContent", () => {
  it("reads canonical structured content", () => {
    const view = readMasterCvContent(
      {
        skills: ["rheology", "lignin", ""],
        employment: [
          { title: "Research Scientist", company: "Nordic Fibre Lab", startDate: "2021-02-01", isCurrent: true },
          { title: "Formulation Chemist", company: "Baltic Coatings", startDate: "2017-09-01", endDate: "2021-01-31" },
          { company: "No title is skipped" },
        ],
        education: [{ degree: "PhD", fieldOfStudy: "Polymer Chemistry", institution: "Chalmers", graduationYear: 2017 }],
        research: [{ title: "Lignin-phenol binders" }],
        languages: [{ language: "Swedish", proficiency: "fluent" }],
      },
      "  Bio-based adhesives.  "
    );
    expect(view.objective).toBe("Bio-based adhesives.");
    expect(view.skills).toEqual(["rheology", "lignin"]);
    expect(view.employment).toEqual([
      { title: "Research Scientist", company: "Nordic Fibre Lab", period: "2021–now" },
      { title: "Formulation Chemist", company: "Baltic Coatings", period: "2017–2021" },
    ]);
    expect(view.education).toEqual([{ degree: "PhD, Polymer Chemistry", detail: "Chalmers · 2017" }]);
    expect(view.research).toEqual(["Lignin-phenol binders"]);
    expect(view.languages).toEqual(["Swedish (fluent)"]);
    expect(hasStructuredContent(view)).toBe(true);
  });

  it("falls back to legacy keys and the legacy text snapshot", () => {
    const legacy = readMasterCvContent({ experience: [{ role: "Chemist" }], publications: ["Paper A"] }, null);
    expect(legacy.employment[0]?.title).toBe("Chemist");
    expect(legacy.research).toEqual(["Paper A"]);

    const text = readMasterCvContent({ extractedText: "Plain CV text" }, null);
    expect(hasStructuredContent(text)).toBe(false);
    expect(text.legacyText).toBe("Plain CV text");
  });

  it("tolerates missing or malformed content", () => {
    const view = readMasterCvContent(null, undefined);
    expect(view.objective).toBeNull();
    expect(hasStructuredContent(view)).toBe(false);
  });
});
