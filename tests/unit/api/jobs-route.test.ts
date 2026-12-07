import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * GET /api/jobs: input validation, workspace scoping and the database-level
 * score ordering (scored page from MatchAnalysis, unscored jobs fill the rest).
 */
vi.mock("@/lib/workspace/context", () => ({
  getWorkspaceContext: vi.fn(() => Promise.resolve({ workspaceId: "ws_1", user: { id: "u1" }, sessionId: "s1" })),
}));
vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    matchAnalysis: { findMany: vi.fn(), count: vi.fn() },
    jobListing: { findMany: vi.fn(), count: vi.fn() },
  },
}));

import { NextRequest } from "next/server";

import { GET } from "@/app/api/jobs/route";
import { prisma } from "@/lib/db/prisma";

const maFindMany = vi.mocked(prisma.matchAnalysis.findMany);
const maCount = vi.mocked(prisma.matchAnalysis.count);
const jlFindMany = vi.mocked(prisma.jobListing.findMany);
const jlCount = vi.mocked(prisma.jobListing.count);

function row(id: string, score: number | null) {
  return {
    id,
    title: `Title ${id}`,
    company: "Acme",
    location: null,
    employmentType: null,
    salaryMin: null,
    salaryMax: null,
    currency: null,
    isRemote: null,
    status: "NEW",
    firstSeenAt: new Date("2026-01-01T00:00:00Z"),
    lastSeenAt: new Date("2026-01-02T00:00:00Z"),
    sourceUrl: "https://example.com",
    matches: score === null ? [] : [{ score, band: "STRONG" }],
    applications: [],
    source: null,
    sourceRefs: [],
  };
}

async function get(query: string) {
  const res = await GET(new NextRequest(`http://localhost/api/jobs?${query}`), {});
  return { status: res.status, json: await res.json() };
}

describe("GET /api/jobs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    ["status=NOT_A_STATUS"],
    ["dateFoundFrom=not-a-date"],
    ["limit=0"],
    ["sortBy=rawPayload"],
  ])("rejects an invalid query (%s) with 400 instead of ignoring every filter", async (query) => {
    const { status, json } = await get(query);
    expect(status).toBe(400);
    expect(json.error.code).toBe("VALIDATION_ERROR");
    expect(jlFindMany).not.toHaveBeenCalled();
  });

  it("accepts several statuses from the table's column filter", async () => {
    jlFindMany.mockResolvedValue([] as never);
    jlCount.mockResolvedValue(0 as never);
    const { status } = await get("status=NEW,SEEN&sortBy=firstSeenAt");
    expect(status).toBe(200);
    const where = (jlFindMany.mock.calls[0]?.[0] as { where: Record<string, unknown> }).where;
    expect(where).toMatchObject({ workspaceId: "ws_1", status: { in: ["NEW", "SEEN"] } });
  });

  it("orders by score in the database and fills the page with unscored jobs", async () => {
    // offset 2, limit 3: the last scored job, then the first two unscored ones.
    maFindMany.mockResolvedValue([{ jobId: "j_scored_3" }] as never);
    maCount.mockResolvedValue(3 as never);
    jlCount.mockResolvedValue(10 as never);
    jlFindMany
      .mockResolvedValueOnce([{ id: "j_new_1" }, { id: "j_new_2" }] as never) // unscored run
      .mockResolvedValueOnce([row("j_new_2", null), row("j_scored_3", 41), row("j_new_1", null)] as never); // page rows

    const { status, json } = await get("sortBy=score&sortDir=desc&offset=2&limit=3");
    expect(status).toBe(200);
    expect(json.data.total).toBe(10);
    // Page order follows the database order, not the order rows came back in.
    expect(json.data.jobs.map((j: { id: string }) => j.id)).toEqual(["j_scored_3", "j_new_1", "j_new_2"]);
    expect(json.data.jobs.map((j: { score: number | null }) => j.score)).toEqual([41, null, null]);

    const scored = maFindMany.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(scored).toMatchObject({
      where: { workspaceId: "ws_1", job: { workspaceId: "ws_1" } },
      orderBy: [{ score: "desc" }, { job: { firstSeenAt: "desc" } }, { jobId: "asc" }],
      skip: 2,
      take: 3,
    });
    const unscored = jlFindMany.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(unscored).toMatchObject({
      where: { AND: [{ workspaceId: "ws_1" }, { matches: { none: { workspaceId: "ws_1" } } }] },
      orderBy: [{ firstSeenAt: "desc" }, { id: "asc" }],
      skip: 0,
      take: 2,
    });
    // The page load is workspace-scoped too.
    const page = jlFindMany.mock.calls[1]?.[0] as { where: Record<string, unknown> };
    expect(page.where).toEqual({ id: { in: ["j_scored_3", "j_new_1", "j_new_2"] }, workspaceId: "ws_1" });
  });

  it("never loads every matching job to sort in memory", async () => {
    maFindMany.mockResolvedValue([{ jobId: "a" }, { jobId: "b" }] as never);
    maCount.mockResolvedValue(500 as never);
    jlCount.mockResolvedValue(900 as never);
    jlFindMany.mockResolvedValueOnce([row("b", 70), row("a", 90)] as never);

    const { json } = await get("sortBy=score&limit=2");
    expect(json.data.jobs.map((j: { id: string }) => j.id)).toEqual(["a", "b"]);
    // Only the page-rows query hits JobListing (no unscored fill needed, no full scan).
    expect(jlFindMany).toHaveBeenCalledTimes(1);
    for (const call of jlFindMany.mock.calls) {
      expect((call[0] as { where: Record<string, unknown> }).where).toHaveProperty("id");
    }
  });

  it("with a score bound, excludes unscored jobs and scopes the bound to the workspace", async () => {
    maFindMany.mockResolvedValue([] as never);
    maCount.mockResolvedValue(0 as never);
    jlCount.mockResolvedValue(0 as never);

    await get("sortBy=score&minScore=60");
    const scored = maFindMany.mock.calls[0]?.[0] as { where: Record<string, unknown> };
    expect(scored.where).toMatchObject({ workspaceId: "ws_1", score: { gte: 60 } });
    // The JobListing filter passed down to MatchAnalysis does not repeat the score relation filter.
    expect(scored.where.job).not.toHaveProperty("matches");
    expect(jlFindMany).not.toHaveBeenCalled();
    const countWhere = (jlCount.mock.calls[0]?.[0] as { where: Record<string, unknown> }).where;
    expect(countWhere).toMatchObject({ matches: { some: { workspaceId: "ws_1", score: { gte: 60 } } } });
  });

  it("treats remote=ANY as no filter", async () => {
    jlFindMany.mockResolvedValue([] as never);
    jlCount.mockResolvedValue(0 as never);
    await get("remote=ANY&sortBy=title");
    const where = (jlFindMany.mock.calls[0]?.[0] as { where: Record<string, unknown> }).where;
    expect(where).not.toHaveProperty("isRemote");
  });

  it.each([
    ["REMOTE", true],
    ["NOT_REMOTE", false],
    ["UNKNOWN", null],
    ["HYBRID", false], // legacy alias: listings cannot distinguish hybrid from on-site
    ["ON_SITE", false],
  ])("maps remote=%s to isRemote=%s", async (value, expected) => {
    jlFindMany.mockResolvedValue([] as never);
    jlCount.mockResolvedValue(0 as never);
    await get(`remote=${value}&sortBy=title`);
    const where = (jlFindMany.mock.calls[0]?.[0] as { where: Record<string, unknown> }).where;
    expect(where.isRemote).toBe(expected);
  });
});
