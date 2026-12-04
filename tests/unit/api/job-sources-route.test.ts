import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

vi.mock("@/lib/workspace/context", () => ({
  getWorkspaceContext: vi.fn(() => Promise.resolve({ workspaceId: "ws_123" })),
}));

vi.mock("@/lib/db/repositories/job-source", () => ({
  listJobSources: vi.fn(),
  createJobSource: vi.fn(),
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

import { GET, POST } from "@/app/api/jobs/sources/route";
import { listJobSources, createJobSource } from "@/lib/db/repositories/job-source";

const mockListJobSources = vi.mocked(listJobSources);
const mockCreateJobSource = vi.mocked(createJobSource);

function makeRequest(url: string, method = "GET", body?: unknown) {
  return new Request(`http://localhost${url}`, {
    method,
    headers: body ? { "content-type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
}

function callHandler(handler: RouteHandler, request: Request, workspace = { workspaceId: "ws_123" }) {
  return handler({ request, workspace, params: Promise.resolve({}) });
}

describe("GET /api/jobs/sources", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });
  afterEach(() => vi.restoreAllMocks());

  it("returns list of job sources", async () => {
    mockListJobSources.mockResolvedValue({
      ok: true,
      data: [{ id: "src_1", workspaceId: "ws_123", name: "Test" }],
    });

    const req = makeRequest("/api/jobs/sources");
    const res = await callHandler(GET, req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.sources).toEqual([{ id: "src_1", workspaceId: "ws_123", name: "Test" }]);
    expect(mockListJobSources).toHaveBeenCalledWith({
      workspaceId: "ws_123",
      enabled: undefined,
      kind: undefined,
    });
  });

  it("handles database errors", async () => {
    mockListJobSources.mockResolvedValue({
      ok: false,
      error: { code: "NOT_FOUND", status: 404, message: "not found" },
    });

    const req = makeRequest("/api/jobs/sources");
    const res = await callHandler(GET, req);

    expect(res.status).toBe(404);
  });
});

describe("POST /api/jobs/sources", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });
  afterEach(() => vi.restoreAllMocks());

  it("creates a job source", async () => {
    mockCreateJobSource.mockResolvedValue({
      ok: true,
      data: { id: "src_1", workspaceId: "ws_123", name: "Test", kind: "greenhouse" },
    });

    const req = makeRequest("/api/jobs/sources", "POST", {
      kind: "GREENHOUSE",
      name: "Test",
      config: { board: "acme" },
    });
    const res = await callHandler(POST, req);
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.source.name).toBe("Test");
    expect(mockCreateJobSource).toHaveBeenCalledWith({
      workspaceId: "ws_123",
      kind: "GREENHOUSE",
      name: "Test",
      config: { board: "acme" },
      enabled: true,
    });
  });

  it("returns 400 for invalid JSON", async () => {
    const req = new Request("http://localhost/api/jobs/sources", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not json",
    });
    const res = await callHandler(POST, req);

    expect(res.status).toBe(400);
  });

  it("returns 400 for invalid configuration", async () => {
    const req = makeRequest("/api/jobs/sources", "POST", {
      kind: "INVALID",
      name: "Test",
    });
    const res = await callHandler(POST, req);

    expect(res.status).toBe(400);
  });
});