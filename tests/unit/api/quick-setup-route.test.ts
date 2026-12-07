import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/repositories/providers", () => ({
  listIntegrationConnections: vi.fn(async () => []),
  upsertIntegrationConnection: vi.fn(async (input: { providerType: string }) => ({
    id: `conn_${input.providerType}`,
    providerType: input.providerType,
    name: input.providerType,
    config: input.config ?? {},
    enabled: input.enabled ?? true,
    requestLimit: input.requestLimit ?? 50,
    hasSecret: Boolean(input.secret),
  })),
  markConnectionSync: vi.fn(async () => ({})),
  getIntegrationConnectionSecret: vi.fn(async () => ({ secretCiphertext: null, secretHint: null })),
}));

vi.mock("@/lib/security/crypto", () => ({
  decryptSecret: vi.fn(() => "secret"),
}));

vi.mock("@/lib/search/connectors", () => ({
  getConnector: vi.fn(() => ({
    providerType: "x",
    name: "x",
    requiresCredential: false,
    test: vi.fn(async () => ({ ok: true, message: "ok" })),
    fetch: vi.fn(async () => ({ jobs: [], status: "ok" })),
  })),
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

type RouteHandler = (ctx: { request: Request; workspace: { workspaceId: string } }) => Promise<Response>;

import { POST } from "@/app/api/settings/quick-setup/route";
import {
  listIntegrationConnections,
  markConnectionSync,
  getIntegrationConnectionSecret,
} from "@/lib/db/repositories/providers";
import { getConnector } from "@/lib/search/connectors";

const mockList = vi.mocked(listIntegrationConnections);
const mockMark = vi.mocked(markConnectionSync);
const mockGetSecret = vi.mocked(getIntegrationConnectionSecret);
const mockConnector = vi.mocked(getConnector);

function makeRequest(body: unknown) {
  return new Request("http://localhost/api/settings/quick-setup", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/settings/quick-setup", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("enables the default keyless providers and returns them", async () => {
    const res = await POST({ request: makeRequest({}), workspace: { workspaceId: "ws_123" } });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.results.length).toBeGreaterThan(0);
    expect(body.tested).toEqual([]);
    for (const row of body.results) expect(row.success).toBe(true);
  });

  it("tests each connection when testConnections is set and reports the outcome", async () => {
    mockList.mockResolvedValueOnce([
      { id: "c1", providerType: "himalayas", name: "himalayas", enabled: true, config: {} },
    ] as never);
    mockGetSecret.mockResolvedValueOnce({ secretCiphertext: null, secretHint: null });
    const connector = {
      providerType: "himalayas",
      name: "himalayas",
      requiresCredential: false,
      test: vi.fn(async () => ({ ok: true, message: "reachable" })),
      fetch: vi.fn(async () => ({ jobs: [], status: "ok" })),
    } as never;
    mockConnector.mockReturnValue(connector);

    const res = await POST({ request: makeRequest({ testConnections: true }), workspace: { workspaceId: "ws_123" } });
    const body = await res.json();
    expect(body.tested).toHaveLength(1);
    expect(body.tested[0]).toMatchObject({ providerType: "himalayas", ok: true });
    expect(mockMark).toHaveBeenCalledWith("ws_123", "c1", "OK", null);
  });

  it("reports a failed connection test as ok:false and does not throw", async () => {
    mockList.mockResolvedValueOnce([
      { id: "c2", providerType: "lever", name: "lever", enabled: true, config: {} },
    ] as never);
    mockGetSecret.mockResolvedValueOnce({ secretCiphertext: null, secretHint: null });
    const connector = {
      providerType: "lever",
      name: "lever",
      requiresCredential: false,
      test: vi.fn(async () => ({ ok: false, message: "company slug required" })),
      fetch: vi.fn(async () => ({ jobs: [], status: "ok" })),
    } as never;
    mockConnector.mockReturnValue(connector);

    const res = await POST({ request: makeRequest({ testConnections: true }), workspace: { workspaceId: "ws_123" } });
    const body = await res.json();
    expect(body.tested[0]).toMatchObject({ providerType: "lever", ok: false, message: "company slug required" });
    expect(mockMark).toHaveBeenCalledWith("ws_123", "c2", "ERROR", "company slug required");
  });
});
