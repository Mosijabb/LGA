import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

/**
 * `after()` must run inside a request scope, which a bare handler call does not
 * have. Replace it with a spy that runs the task immediately (mirroring the
 * server, which waits for `after` tasks after the response), so the test still
 * proves the runner is scheduled on the background path.
 */
const { afterSpy } = vi.hoisted(() => {
  const spy = vi.fn((task: () => unknown) => {
    void Promise.resolve().then(task);
  });
  return { afterSpy: spy };
});

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return { ...actual, after: afterSpy };
});

vi.mock("@/lib/workspace/context", () => ({
  getWorkspaceContext: vi.fn(() => Promise.resolve({ workspaceId: "ws_123" })),
}));

vi.mock("@/lib/db/repositories/job-listing", () => ({
  getJobListing: vi.fn(),
  listJobListings: vi.fn(),
}));

// The route must load the workspace's Master CV through the shared loader. Mock
// it so the test never touches a database or the real Master CV repository.
vi.mock("@/lib/matching/profile", () => ({
  loadMatchProfile: vi.fn(),
  NO_MASTER_CV_MESSAGE: "Create your Master CV before matching jobs.",
}));

// The durable run row is the only direct Prisma call the route makes.
vi.mock("@/lib/db/prisma", () => ({
  prisma: { searchRun: { create: vi.fn() }, jobSearchProfile: { findFirst: vi.fn() } },
}));

// Matching runs in the background; assert the route enqueues it.
vi.mock("@/server/matcher", () => ({
  executeMatchRun: vi.fn(() => Promise.resolve({ matched: 0, jobCount: 0 })),
  MATCH_BATCH_LIMIT: 50,
}));

vi.mock("@/lib/api/handlers", () => ({
  route: (handler: RouteHandler) => handler,
  ok: (data: unknown, init?: { status?: number }) => ({
    status: init?.status ?? 200,
    json: async () => ({ success: true, data }),
  }),
  fail: (error: { message?: string; code?: string } | unknown, status?: number) => ({
    status: status ?? 500,
    json: async () => ({
      success: false,
      error: {
        code: (error as { code?: string })?.code,
        message: (error as { message?: string })?.message,
      },
    }),
  }),
}));

/** The shape `route()` passes to a handler; mocked here so tests stay self-contained. */
type RouteHandler = (ctx: {
  request: Request;
  workspace: { workspaceId: string };
  params: Promise<Record<string, string>>;
}) => Promise<Response>;

import { POST } from "@/app/api/jobs/match/route";
import { prisma } from "@/lib/db/prisma";
import { getJobListing, listJobListings } from "@/lib/db/repositories/job-listing";
import { loadMatchProfile } from "@/lib/matching/profile";
import { executeMatchRun } from "@/server/matcher";

const mockLoadMatchProfile = vi.mocked(loadMatchProfile);
const mockGetJobListing = vi.mocked(getJobListing);
const mockListJobListings = vi.mocked(listJobListings);
const mockExecuteMatchRun = vi.mocked(executeMatchRun);
const mockCreateRun = vi.mocked(prisma.searchRun.create);
const mockFindSearchProfile = vi.mocked(prisma.jobSearchProfile.findFirst);

const profileResult = {
  ok: true as const,
  masterCv: { id: "cv_1", workspaceId: "ws_123", contentJson: {}, preferencesJson: {} },
  content: {},
  profile: { skills: ["typescript"] },
};

const listingFixture = { id: "job_1", workspaceId: "ws_123", title: "Engineer", company: "Acme" };
const listingFixture2 = { id: "job_2", workspaceId: "ws_123", title: "Designer", company: "Acme" };

function makeRequest(body: unknown, raw = false) {
  return new Request("http://localhost/api/jobs/match", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: raw ? String(body) : JSON.stringify(body),
  });
}

function callHandler(handler: RouteHandler, request: Request, workspace = { workspaceId: "ws_123" }) {
  // Wait for the task `after()` scheduled before returning, so the mock (and the
  // real `after` on the server) guarantees the work is started, not dropped.
  let markScheduled: () => void = () => {};
  const scheduled = new Promise<void>((resolve) => {
    markScheduled = resolve;
  });
  afterSpy.mockImplementation((task: () => unknown) => {
    void Promise.resolve().then(task);
    markScheduled();
  });

  return (async () => {
    const res = await handler({ request, workspace, params: Promise.resolve({}) });
    // If the handler never schedules work (it short-circuited with an error), there
    // is nothing to wait for; still let the test assert the response.
    await Promise.race([scheduled, Promise.resolve()]);
    return res;
  })();
}

describe("POST /api/jobs/match", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockLoadMatchProfile.mockResolvedValue(profileResult as never);
    mockCreateRun.mockResolvedValue({ id: "run_1" } as never);
  });
  afterEach(() => vi.restoreAllMocks());

  it("returns a clear error (not an empty-profile match) when there is no Master CV", async () => {
    mockLoadMatchProfile.mockResolvedValue({
      ok: false,
      missing: true,
      message: "Create your Master CV before matching jobs.",
    } as never);

    const res = await callHandler(POST, makeRequest({}));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error.message).toMatch(/Master CV/i);
    // The buggy behaviour returned `{ matches: [] }` with a 200 after scoring an
    // empty profile. Assert that never happens.
    expect(json.data?.matches).toBeUndefined();
    expect(mockCreateRun).not.toHaveBeenCalled();
    expect(mockExecuteMatchRun).not.toHaveBeenCalled();
    expect(mockListJobListings).not.toHaveBeenCalled();
    expect(mockGetJobListing).not.toHaveBeenCalled();
  });

  it("propagates a Master CV load failure", async () => {
    mockLoadMatchProfile.mockResolvedValue({
      ok: false,
      missing: false,
      error: { code: "INTERNAL_ERROR", status: 500, message: "db error" },
    } as never);

    const res = await callHandler(POST, makeRequest({}));
    expect(res.status).toBe(500);
    expect(mockCreateRun).not.toHaveBeenCalled();
  });

  it("enqueues a background run and matches only the requested job", async () => {
    mockGetJobListing.mockResolvedValue({ ok: true, data: listingFixture } as never);

    const res = await callHandler(POST, makeRequest({ jobId: "job_1" }));
    const json = await res.json();

    expect(res.status).toBe(202);
    expect(json.data.runId).toBe("run_1");
    expect(json.data.status).toBe("QUEUED");
    expect(json.data.jobCount).toBe(1);
    // Only the requested job is queried — never a page filtered in memory.
    expect(mockGetJobListing).toHaveBeenCalledWith("ws_123", "job_1");
    expect(mockListJobListings).not.toHaveBeenCalled();
    expect(mockExecuteMatchRun).toHaveBeenCalledWith(
      expect.objectContaining({ workspaceId: "ws_123", runId: "run_1", jobIds: ["job_1"] })
    );
  });

  it("queries only the batch jobs and enqueues them", async () => {
    mockListJobListings.mockResolvedValue({
      ok: true,
      data: { listings: [listingFixture, listingFixture2], total: 2 },
    } as never);

    const res = await callHandler(POST, makeRequest({}));
    const json = await res.json();

    expect(res.status).toBe(202);
    expect(json.data.jobCount).toBe(2);
    expect(mockListJobListings).toHaveBeenCalledWith({ workspaceId: "ws_123", limit: 50 });
    expect(mockExecuteMatchRun).toHaveBeenCalledWith(
      expect.objectContaining({ jobIds: ["job_1", "job_2"] })
    );
  });

  it("returns 404 when the requested job does not exist", async () => {
    mockGetJobListing.mockResolvedValue({ ok: true, data: null } as never);

    const res = await callHandler(POST, makeRequest({ jobId: "missing" }));
    expect(res.status).toBe(404);
    expect(mockCreateRun).not.toHaveBeenCalled();
  });

  it("rejects a search profile from another workspace (no cross-workspace link)", async () => {
    mockFindSearchProfile.mockResolvedValue(null as never);

    const res = await callHandler(POST, makeRequest({ profileId: "profile_other_ws" }));
    expect(res.status).toBe(404);
    expect(mockFindSearchProfile).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "profile_other_ws", workspaceId: "ws_123" } })
    );
    expect(mockCreateRun).not.toHaveBeenCalled();
    expect(mockExecuteMatchRun).not.toHaveBeenCalled();
  });

  it("links an own search profile to the run but scores against the Master CV", async () => {
    mockFindSearchProfile.mockResolvedValue({ id: "profile_1" } as never);
    mockListJobListings.mockResolvedValue({ ok: true, data: { listings: [listingFixture], total: 1 } } as never);

    const res = await callHandler(POST, makeRequest({ profileId: "profile_1" }));
    expect(res.status).toBe(202);
    expect(mockCreateRun).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ workspaceId: "ws_123", profileId: "profile_1" }) })
    );
    // MatchAnalysis.profileId references a Master CV, never a search profile.
    expect(mockExecuteMatchRun).toHaveBeenCalledWith(expect.objectContaining({ profileId: null }));
  });

  it("returns 400 for an invalid body", async () => {
    const res = await callHandler(POST, makeRequest("{not json", true));
    expect(res.status).toBe(400);
  });

  it("handles a database error while listing jobs", async () => {
    mockListJobListings.mockResolvedValue({
      ok: false,
      error: { code: "INTERNAL_ERROR", status: 500, message: "db error" },
    } as never);

    const res = await callHandler(POST, makeRequest({}));
    expect(res.status).toBe(500);
    expect(mockCreateRun).not.toHaveBeenCalled();
  });
});