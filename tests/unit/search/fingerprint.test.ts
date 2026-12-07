import { describe, expect, it } from "vitest";

import { jobFingerprint } from "@/lib/search/fingerprint";
import { cityMatchKey, foldDiacritics, normalizeCompanyName, titleCore } from "@/lib/search/normalize";

// Cases ported from Job Radar's tests/test_dedup_city.py.
describe("cityMatchKey", () => {
  it.each([
    ["Göteborg", "goteborg"],
    ["Gothenburg", "goteborg"],
    ["GÖTEBORG", "goteborg"],
    ["Göteborgs kommun, Sverige", "goteborg"],
    ["Hybrid - Gothenburg", "goteborg"],
    ["Gothenburg, Sweden", "goteborg"],
    ["Göteborg, Västra Götalands län", "goteborg"],
    ["Malmö", "malmo"],
    ["München", "munich"],
    ["Zürich", "zurich"],
    ["Borås", "boras"],
    ["Remote", "remote"],
    ["Hybrid - London", "london"],
    ["Saint-Sulpice", "saint-sulpice"],
    ["", ""],
  ])("%s -> %s", (input, key) => {
    expect(cityMatchKey(input)).toBe(key);
  });
});

describe("normalizeCompanyName", () => {
  it("drops trailing legal forms only", () => {
    expect(normalizeCompanyName("Sylvan Bond AB")).toBe("Sylvan Bond");
    expect(normalizeCompanyName("Kemira Oyj")).toBe("Kemira");
    expect(normalizeCompanyName("Acme AB (publ)")).toBe("Acme");
    expect(normalizeCompanyName("Data as a Service AB")).toBe("Data as a Service");
    expect(normalizeCompanyName("AB")).toBe("AB");
  });
});

describe("titleCore", () => {
  it("drops gender tags and a trailing city that is the job's or a known alias", () => {
    expect(titleCore("Polymer Scientist (m/f/d) - Gothenburg", "Göteborg")).toBe("polymer-scientist");
    expect(titleCore("Adhesive Chemist – Remote")).toBe("adhesive-chemist");
    expect(titleCore("Engineer - Process Development", "Lund")).toBe("engineer-process-development");
  });

  it("folds diacritics", () => {
    expect(foldDiacritics("Kemist – Ytbehandling, Borås")).toBe("kemist – ytbehandling, boras");
  });
});

describe("jobFingerprint", () => {
  const base = { company: "Sylvan Bond AB", title: "Adhesive Chemist", location: "Göteborg", sourceUrl: "https://a.example/1" };

  it("is equal for the same job from different sources (URL, suffix, city spelling differ)", () => {
    const other = { company: "Sylvan Bond", title: "Adhesive Chemist - Gothenburg", location: "Gothenburg, Sweden", sourceUrl: "https://b.example/xyz" };
    expect(jobFingerprint(other)).toBe(jobFingerprint(base));
  });

  it("differs when the city differs", () => {
    expect(jobFingerprint({ ...base, location: "Stockholm" })).not.toBe(jobFingerprint(base));
  });

  it("falls back to the URL when the company is unknown", () => {
    const a = jobFingerprint({ ...base, company: "Unknown" });
    const b = jobFingerprint({ ...base, company: "Unknown", sourceUrl: "https://a.example/2" });
    expect(a).not.toBe(b);
  });
});
