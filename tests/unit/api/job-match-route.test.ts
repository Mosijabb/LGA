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

const mockListJobListings = vi.mocked(listJobListings);
const mockUpsertMatchAnalysis = vi.mocked(upsertMatchAnalysis);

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
  });
  afterEach(() => vi.restoreAllMocks());

  it("matches jobs against an empty profile", async () => {
    mockListJobListings.mockResolvedValue({
      ok: true,
      data: {
        listings: [
          {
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
          },
        ],
        total: 1,
      },
    });
    mockUpsertMatchAnalysis.mockResolvedValue({
      ok: true,
      data: { id: "ma_1" },
    });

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

  it("matches a specific job when jobId is provided", async () => {
    mockListJobListings.mockResolvedValue({
      ok: true,
      data: {
        listings: [
          {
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
          },
        ],
        total: 1,
      },
    });
    mockUpsertMatchAnalysis.mockResolvedValue({ ok: true, data: { id: "ma_1" } });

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
    });

    const req = makeRequest({});
    const res = await callHandler(POST, req);

    expect(res.status).toBe(500);
  });
});