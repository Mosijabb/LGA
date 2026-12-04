import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

vi.mock("@/lib/workspace/context", () => ({
  getWorkspaceContext: vi.fn(() => Promise.resolve({ workspaceId: "ws_123" })),
}));

vi.mock("@/lib/db/repositories/job-listing", () => ({
  listJobListings: vi.fn(),
}));
vi.mock("@/lib/db/repositories/match-analysis", () => ({
  upsertMatchAnalysis: vi.fn(),
}));
// The route must load the workspace's Master CV before scoring. Mock the
// repository so the test does not touch a database.
vi.mock("@/lib/db/repositories/profile", () => ({
  getMasterCvContent: vi.fn(),
}));
vi.mock("@/lib/api/handlers", () => ({
  route: (handler: RouteHandler) => handler,
  ok: (data: unknown, init?: { status?: number }) => ({
    status: init?.status ?? 200,
    json: async () => data,
  }),
  fail: (error: unknown, status?: number) => ({
    status: status ?? 500,
    json: async () => error,
  }),
}));

/** The shape `route()` passes to a handler; mocked here so tests stay self-contained. */
type RouteHandler = (ctx: { request: Request; workspace: { workspaceId: string }; params: Promise<Record<string, string>> }) => Promise<Response>;

import { POST } from "@/app/api/jobs/match/route";
import { listJobListings } from "@/lib/db/repositories/job-listing";
import { upsertMatchAnalysis } from "@/lib/db/repositories/match-analysis";
import { getMasterCvContent } from "@/lib/db/repositories/profile";

const mockListJobListings = vi.mocked(listJobListings);
const mockUpsertMatchAnalysis = vi.mocked(upsertMatchAnalysis);
const mockGetMasterCvContent = vi.mocked(getMasterCvContent);

/** A minimal Master CV row + content the matcher can derive a profile from. */
const masterCvFixture = {
  masterCv: {
    id: "cv_1",
    workspaceId: "ws_123",
    contentJson: { skills: ["typescript"], employment: [], education: [] },
    preferencesJson: {},
  },
  content: { skills: ["typescript"], employment: [], education: [] },
} as unknown as Awaited<ReturnType<typeof getMasterCvContent>> extends { ok: true; data: infer D } ? D : never;

const listingFixture = {
  id: "job_1",
  workspaceId: "ws_123",
  title: "Engineer",
  company: "Acme",
  sourceUrl: "https://example.com/jobs/1",
  rawPayload: { description: "", requirements: [], skills: [] },
  location: null,
  isRemote: null,
  employmentType: null,
  currency: null,
  salaryMin: null,
  salaryMax: null,
};

function makeRequest(body: unknown) {
  return new Request("http://localhost/api/jobs/match", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function callHandler(handler: RouteHandler, request: Request, workspace = { workspaceId: "ws_123" }) {
  return handler({ request, workspace, params: Promise.resolve({}) });
}

describe("POST /api/jobs/match", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockGetMasterCvContent.mockResolvedValue({ ok: true, data: masterCvFixture } as never);
  });
  afterEach(() => vi.restoreAllMocks());

  it("matches jobs against the workspace Master CV", async () => {
    mockListJobListings.mockResolvedValue({
      ok: true,
      data: { listings: [listingFixture], total: 1 },
    } as never);
    mockUpsertMatchAnalysis.mockResolvedValue({ ok: true, data: { id: "ma_1" } } as never);

    const req = makeRequest({});
    const res = await callHandler(POST, req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.matches).toHaveLength(1);
    expect(json.matches[0].jobId).toBe("job_1");
    expect(mockUpsertMatchAnalysis).toHaveBeenCalledWith({
      workspaceId: "ws_123",
      jobId: "job_1",
      profileId: null,
      score: expect.any(Number),
      band: expect.any(String),
      breakdownJson: expect.any(Object),
      evidenceJson: {},
      matchedJson: expect.any(Object),
      missingJson: expect.any(Object),
      concernsJson: expect.any(Object),
      reasonsJson: expect.any(Object),
      weightsJson: expect.any(Object),
      semanticDelta: null,
    });
  });

  it("returns 400 when there is no Master CV", async () => {
    mockGetMasterCvContent.mockResolvedValue({ ok: true, data: null } as never);

    const req = makeRequest({});
    const res = await callHandler(POST, req);

    expect(res.status).toBe(400);
    expect(mockListJobListings).not.toHaveBeenCalled();
  });

  it("matches a specific job when jobId is provided", async () => {
    mockListJobListings.mockResolvedValue({
      ok: true,
      data: { listings: [listingFixture], total: 1 },
    } as never);
    mockUpsertMatchAnalysis.mockResolvedValue({ ok: true, data: { id: "ma_1" } } as never);

    const req = makeRequest({ jobId: "job_1" });
    const res = await callHandler(POST, req);

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.matches).toHaveLength(1);
  });

  it("returns 400 for invalid body", async () => {
    const req = new Request("http://localhost/api/jobs/match", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not json",
    });
    const res = await callHandler(POST, req);

    expect(res.status).toBe(400);
  });

  it("handles database errors", async () => {
    mockListJobListings.mockResolvedValue({
      ok: false,
      error: { code: "INTERNAL_ERROR", status: 500, message: "db error" },
    } as never);

    const req = makeRequest({});
    const res = await callHandler(POST, req);

    expect(res.status).toBe(500);
  });
});