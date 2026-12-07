import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * SSRF regression: user-supplied job-source endpoints are validated when they
 * are saved or tested, and the RSS connector fetches through safeFetch (so the
 * check also holds for rows stored before validation existed).
 */
vi.mock("@/lib/workspace/context", () => ({
  getWorkspaceContext: vi.fn(async () => ({ workspaceId: "ws_1", user: { id: "u1" }, sessionId: "s1" })),
}));
vi.mock("@/lib/db/repositories/providers", () => ({
  listIntegrationConnections: vi.fn(async () => []),
  upsertIntegrationConnection: vi.fn(async (input: Record<string, unknown>) => ({ id: "c1", ...input })),
  deleteIntegrationConnection: vi.fn(),
  markConnectionSync: vi.fn(async () => ({ count: 1 })),
}));
vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    integrationConnection: {
      findFirst: vi.fn(async () => ({
        id: "c_old",
        providerType: "rss",
        endpoint: "http://169.254.169.254/latest/meta-data/",
        config: {},
        secretCiphertext: null,
      })),
    },
  },
}));
vi.mock("@/lib/security/crypto", () => ({ sealSecret: vi.fn(), decryptSecret: vi.fn() }));
// DNS: "internal.example" resolves to a private address, everything else is public.
vi.mock("node:dns", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:dns")>();
  const lookup = vi.fn(async (host: string) =>
    host === "internal.example" ? [{ address: "10.0.0.7", family: 4 }] : [{ address: "93.184.216.34", family: 4 }]
  );
  return { ...actual, default: { ...actual, promises: { ...actual.promises, lookup } } };
});

import { NextRequest } from "next/server";

import { POST as saveConnection } from "@/app/api/settings/connections/route";
import { POST as testConnection } from "@/app/api/settings/connections/test/route";
import { markConnectionSync, upsertIntegrationConnection } from "@/lib/db/repositories/providers";
import { getConnector } from "@/lib/search/connectors";

function post(url: string, body: unknown) {
  return new NextRequest(url, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
}

describe("job-source endpoint SSRF checks", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    "http://169.254.169.254/latest/meta-data/",
    "http://127.0.0.1:5432/",
    "http://[::1]/feed",
    "http://internal.example/feed.xml",
    "file:///etc/passwd",
  ])("refuses to save an RSS source pointing at %s", async (endpoint) => {
    const res = await saveConnection(
      post("http://localhost/api/settings/connections", { providerType: "rss", name: "Feed", endpoint })
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(vi.mocked(upsertIntegrationConnection)).not.toHaveBeenCalled();
  });

  it("saves an RSS source with a public URL", async () => {
    const res = await saveConnection(
      post("http://localhost/api/settings/connections", {
        providerType: "rss",
        name: "Feed",
        endpoint: "https://jobs.example.com/feed.xml",
      })
    );
    expect(res.status).toBe(201);
  });

  it("refuses to test a draft that points at a private address", async () => {
    const res = await testConnection(
      post("http://localhost/api/settings/connections/test", { providerType: "rss", endpoint: "http://10.1.2.3/feed" })
    );
    const body = await res.json();
    expect(body.data.ok).toBe(false);
    expect(body.data.message).toMatch(/not allowed/i);
  });

  it("refuses to test a stored legacy row with a metadata URL and records the error in-workspace", async () => {
    const res = await testConnection(post("http://localhost/api/settings/connections/test", { id: "c_old" }));
    const body = await res.json();
    expect(body.data.ok).toBe(false);
    expect(vi.mocked(markConnectionSync)).toHaveBeenCalledWith("ws_1", "c_old", "ERROR", expect.any(String));
  });

  it("the RSS connector itself refuses private targets at fetch time", async () => {
    const rss = getConnector("rss")!;
    const outcome = await rss.fetch({ providerType: "rss", endpoint: "http://169.254.169.254/" }, {});
    expect(outcome.status).toBe("error");
    expect(outcome.jobs).toEqual([]);
    const tested = await rss.test({ providerType: "rss", endpoint: "http://internal.example/feed" });
    expect(tested.ok).toBe(false);
  });
});
