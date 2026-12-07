import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Mock the OpenRouter client boundary so tests never call a provider.
const sendMock = vi.fn();

// The AI routes require a workspace; default to a signed-in one.
const getWorkspaceContextMock = vi.fn(async () => ({ workspaceId: "w1" }));
vi.mock("@/lib/workspace/context", () => ({ getWorkspaceContext: () => getWorkspaceContextMock() }));

vi.mock("@/lib/openrouter/client", () => ({
  getOpenRouterClient: () => ({ chat: { send: sendMock }, models: { get: vi.fn() } }),
  resetOpenRouterClient: () => {},
}));

vi.mock("@/lib/ai/rate-limit/config", () => ({
  getProductionRateLimiter: () => ({
    hit: vi.fn().mockResolvedValue({ allowed: true, used: 1, remaining: 9, resetAt: Date.now() + 60_000, limited: false }),
  }),
}));

import { POST } from "@/app/api/ai/classify/route";

function request(body: unknown): Request {
  return new Request("http://localhost/api/ai/classify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/ai/classify", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    sendMock.mockReset();
    process.env = {
      AI_API_ENABLED: "true",
      OPENROUTER_API_KEY: "sk-test",
      OPENROUTER_DEFAULT_MODEL: "vendor/model",
      OPENROUTER_ALLOWED_MODELS: "vendor/model",
      ...originalEnv,
    } as NodeJS.ProcessEnv;
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it("returns 400 when text is missing", async () => {
    const res = await POST(request({}));
    expect(res.status).toBe(400);
  });

  it("returns 400 when text is blank", async () => {
    const res = await POST(request({ text: "   " }));
    expect(res.status).toBe(400);
  });

  it("returns 503 when the AI service is disabled", async () => {
    process.env = { ...process.env, OPENROUTER_API_KEY: "" } as NodeJS.ProcessEnv;
    const res = await POST(request({ text: "hello" }));
    expect(res.status).toBe(503);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("returns the validated structured object on success", async () => {
    sendMock.mockResolvedValueOnce({
      model: "vendor/model",
      choices: [{ delta: { content: '{"topic":"billing","sentiment":"negative","summary":"Charged twice"}' } }],
      usage: { promptTokens: 5, completionTokens: 4, totalTokens: 9 },
      id: "gen-1",
    });

    const res = await POST(request({ text: "I was charged twice for this order." }));
    expect(res.status).toBe(200);
    const payload = await res.json();
    expect(payload.success).toBe(true);
    expect(payload.data).toEqual({
      topic: "billing",
      sentiment: "negative",
      summary: "Charged twice",
    });
    expect(res.headers.get("x-request-id")).toMatch(/[0-9a-f-]{36}/);
  });

  it("returns 400 when the provider output violates the schema", async () => {
    sendMock.mockResolvedValueOnce({
      model: "vendor/model",
      choices: [{ delta: { content: '{"topic":"nope","sentiment":"weird"}' } }],
      usage: null,
      id: "gen-2",
    });

    const res = await POST(request({ text: "hello there" }));
    expect(res.status).toBe(400);
    const payload = await res.json();
    expect(payload.success).toBe(false);
  });

  it("does not leak provider error text on failure", async () => {
    sendMock.mockRejectedValueOnce(new Error("OPENROUTER_KEY=sk-live-SECRET upstream exploded"));
    const res = await POST(request({ text: "hello" }));
    const raw = JSON.stringify(await res.json());
    expect(raw).not.toContain("sk-live-SECRET");
    expect(raw).not.toContain("upstream exploded");
  });
});

describe("POST /api/ai/classify without a session", () => {
  it("answers 401 and never calls the provider", async () => {
    const { appErrors } = await import("@/lib/errors/app-error");
    getWorkspaceContextMock.mockRejectedValueOnce(appErrors.unauthenticated("Please sign in to continue."));
    const res = await POST(request({ text: "hello" }));
    expect(res.status).toBe(401);
    expect(sendMock).not.toHaveBeenCalled();
  });
});
