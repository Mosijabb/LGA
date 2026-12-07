import { beforeEach, describe, expect, it, vi } from "vitest";

// runDiscovery only touches the database through these two repositories and
// fetches through the connector registry: mock all three so no network or
// database is used.
vi.mock("@/lib/db/repositories/job-listing", () => ({
  upsertJobListing: vi.fn(async (_ws: string, _src: string, data: { title: string }) => ({
    ok: true,
    data: { listing: { id: `job-${data.title}`, sourceUrl: "https://example.com" }, created: true },
  })),
}));
vi.mock("@/lib/db/repositories/job-source-ref", () => ({
  upsertJobSourceRef: vi.fn(async () => ({ ok: true, data: {} })),
}));
vi.mock("@/lib/search/connectors", () => ({
  getConnector: vi.fn(),
}));

import { upsertJobListing } from "@/lib/db/repositories/job-listing";
import { getConnector } from "@/lib/search/connectors";
import { runDiscovery } from "@/lib/search/discover";
import type { NormalizedJob } from "@/lib/search/types";

function posting(title: string, company: string): NormalizedJob {
  return {
    externalId: `${company}-${title}`,
    sourceUrl: `https://example.com/${encodeURIComponent(company)}/${encodeURIComponent(title)}`,
    title,
    company,
    location: null,
    employmentType: "FULL_TIME",
    salaryRaw: null,
    salaryMin: null,
    salaryMax: null,
    currency: null,
    isRemote: null,
    description: "",
    requirements: [],
    responsibilities: [],
    raw: {},
  };
}

describe("runDiscovery with Job Preferences exclusions", () => {
  beforeEach(() => {
    vi.mocked(upsertJobListing).mockClear();
    vi.mocked(getConnector).mockReturnValue({
      providerType: "demo",
      name: "Demo",
      requiresCredential: false,
      test: async () => ({ ok: true, message: "ok" }),
      fetch: async () => ({
        status: "ok",
        jobs: [
          posting("Adhesive Chemist", "Sylvan Bond AB"),
          posting("Senior Adhesive Chemist", "Northwood Materials"),
          posting("Resin Engineer", "Meta Platforms"),
          posting("Metallurgist", "Metal Works"),
        ],
      }),
    } as never);
  });

  it("does not ingest excluded companies or title keywords and counts them", async () => {
    const { results, stats } = await runDiscovery({
      workspaceId: "ws_1",
      runId: "run_1",
      sources: [{ id: "conn_1", jobSourceId: "src_1", providerType: "demo" }],
      query: { limit: 10 },
      exclusions: { excludedCompanies: ["meta"], excludedKeywords: ["senior"] },
    });

    const ingested = vi.mocked(upsertJobListing).mock.calls.map((call) => call[2].title);
    expect(ingested).toEqual(["Adhesive Chemist", "Metallurgist"]);
    expect(stats).toMatchObject({ discovered: 4, newListings: 2, excluded: 2, failed: 0 });
    expect(results[0]).toMatchObject({ fetched: 4, new: 2, excluded: 2 });
  });

  it("ingests everything without exclusions", async () => {
    const { stats } = await runDiscovery({
      workspaceId: "ws_1",
      runId: "run_2",
      sources: [{ id: "conn_1", jobSourceId: "src_1", providerType: "demo" }],
      query: { limit: 10 },
    });
    expect(stats).toMatchObject({ newListings: 4, excluded: 0 });
  });
});
