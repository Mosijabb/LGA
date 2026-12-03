import { describe, expect, it } from "vitest";

import { canonicalJobKey, normalizeUrl } from "@/lib/search/pure";
import type { NormalizedJob } from "@/lib/search/connectors";

function job(overrides: Partial<NormalizedJob> = {}): NormalizedJob {
  return {
    externalId: "123",
    sourceUrl: "https://example.com/jobs/1",
    title: "Engineer",
    company: "Acme",
    location: "Remote",
    employmentType: "FULL_TIME",
    salaryRaw: null,
    salaryMin: null,
    salaryMax: null,
    currency: null,
    isRemote: true,
    description: "desc",
    requirements: [],
    responsibilities: [],
    raw: {},
    ...overrides,
  };
}

describe("normalizeUrl", () => {
  it("lowercases host and strips fragment/trailing slash", () => {
    expect(normalizeUrl("https://Example.com/jobs/1/?a=1#top")).toBe("https://example.com/jobs/1?a=1");
  });
  it("returns trimmed input when not a URL", () => {
    expect(normalizeUrl("  not a url  ")).toBe("not a url");
  });
});

describe("canonicalJobKey", () => {
  it("prefers the normalized URL", () => {
    const key = canonicalJobKey(job({ sourceUrl: "https://Example.com/jobs/1#x" }));
    expect(key).toContain("example.com/jobs/1");
  });
  it("falls back to a content hash when no URL", () => {
    const key = canonicalJobKey(job({ sourceUrl: "" }));
    expect(key.startsWith("content:")).toBe(true);
  });
  it("treats the same job with/without fragment as identical", () => {
    const a = canonicalJobKey(job({ sourceUrl: "https://x.com/j/1" }));
    const b = canonicalJobKey(job({ sourceUrl: "https://x.com/j/1#frag" }));
    expect(a).toBe(b);
  });
});
