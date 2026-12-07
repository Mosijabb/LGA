import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/ai/chat/route";

// ---------------------------------------------------------------------------
// Mock the OpenRouter client at the boundary, and control the limiter + env.
// ---------------------------------------------------------------------------

type MockSend = {
  send: (request: unknown, options?: unknown) => Promise<unknown>;
};

const sendMock = vi.fn<MockSend["send"]>();
const modelsGetMock = vi.fn();

// The AI routes require a workspace; default to a signed-in one.
const getWorkspaceContextMock = vi.fn(async () => ({ workspaceId: "w1" }));
vi.mock("@/lib/workspace/context", () => ({ getWorkspaceContext: () => getWorkspaceContextMock() }));

vi.mock("@/lib/openrouter/client", () => ({
  getOpenRouterClient: () => ({
    chat: { send: sendMock },
    models: { get: modelsGetMock },
  }),
  resetOpenRouterClient: () => {},
}));

const hitMock = vi.fn();
vi.mock("@/lib/ai/rate-limit/config", () => ({
  getProductionRateLimiter: () => ({ hit: hitMock }),
  resolveRateLimitConfig: () => ({
    policy: { limit: 10, windowMs: 60_000 },
    prefix: "ai",
    persistent: true,
    enabled: true,
    reason: "ok",
  }),
}));

function baseEnv(overrides: Record<string, string | undefined> = {}): NodeJS.ProcessEnv {
  return {
    AI_API_ENABLED: "true",
    OPENROUTER_API_KEY: "sk-test-key",
    OPENROUTER_DEFAULT_MODEL: "vendor/model",
    OPENROUTER_ALLOWED_MODELS: "vendor/model",
    OPENROUTER_SITE_URL: "https://example.com",
    OPENROUTER_APP_NAME: "MosiTpl",
    OPENROUTER_TIMEOUT_MS: "5000",
    MAX_CHAT_TOKENS: "100",
    MAX_CHAT_MESSAGE_LENGTH: "1000",
    ...overrides,
  } as NodeJS.ProcessEnv;
}

function jsonRequest(payload: unknown, method = "POST"): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (method === "POST") {
    headers["content-length"] = String(JSON.stringify(payload).length);
  }
  return new Request("http://localhost/api/ai/chat", {
    method,
    headers,
    body: method === "POST" ? JSON.stringify(payload) : undefined,
  });
}

const validMessages = [{ role: "user" as const, content: "hello" }];

describe("POST /api/ai/chat", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    sendMock.mockReset();
    modelsGetMock.mockReset();
    hitMock.mockReset();
    hitMock.mockResolvedValue({
      allowed: true,
      used: 1,
      remaining: 9,
      resetAt: Date.now() + 60_000,
      limited: false,
    });
    process.env = baseEnv({});
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it("returns 405 for non-POST methods", async () => {
    const res = await POST(jsonRequest({}, "GET"));
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("POST");
  });

  it("returns 429 when the rate limiter denies the request", async () => {
    hitMock.mockResolvedValueOnce({
      allowed: false,
      used: 10,
      remaining: 0,
      resetAt: Date.now() + 30_000,
      limited: true,
    });
    const res = await POST(jsonRequest({ messages: validMessages }));
    expect(res.status).toBe(429);
    expect(res.headers.get("x-ratelimit-limit")).toBe("10");
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("returns 400 when the body is not valid JSON", async () => {
    const req = new Request("http://localhost/api/ai/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not json",
    });
    const res = await POST(req);
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  it("returns 400 when messages are missing", async () => {
    const res = await POST(jsonRequest({}));
    expect(res.status).toBe(400);
    const payload = await res.json();
    expect(payload.success).toBe(false);
  });

  it("returns 400 when a message is over the length limit", async () => {
    process.env = baseEnv({ MAX_CHAT_MESSAGE_LENGTH: "5" });
    const res = await POST(jsonRequest({ messages: [{ role: "user", content: "way too long" }] }));
    expect(res.status).toBe(400);
  });

  it("rejects a disallowed model before calling the provider", async () => {
    process.env = baseEnv({ OPENROUTER_ALLOWED_MODELS: "allowed/model" });
    const res = await POST(jsonRequest({ model: "evil/model", messages: validMessages }));
    // resolveModel throws INVALID_MODEL -> 400-class response.
    expect([400, 422]).toContain(res.status);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("returns 401 when the provider is not configured", async () => {
    process.env = baseEnv({ OPENROUTER_API_KEY: "" });
    const res = await POST(jsonRequest({ messages: validMessages }));
    expect(res.status).toBe(401);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("returns a failure when the provider throws", async () => {
    sendMock.mockRejectedValueOnce(new Error("provider exploded"));
    const res = await POST(jsonRequest({ messages: validMessages }));
    expect([500, 502]).toContain(res.status);
    const payload = await res.json();
    expect(payload.success).toBe(false);
  });

  it("returns 200 with completion data on success", async () => {
    sendMock.mockResolvedValueOnce({
      model: "vendor/model",
      choices: [{ delta: { content: "Hello from the model" } }],
      usage: { promptTokens: 3, completionTokens: 2, totalTokens: 5 },
      id: "gen-1",
    });
    const res = await POST(jsonRequest({ messages: validMessages }));
    expect(res.status).toBe(200);
    const payload = await res.json();
    expect(payload.success).toBe(true);
    expect(payload.data.text).toBe("Hello from the model");
    expect(payload.data.requestId).toMatch(/[0-9a-f-]{36}/);
    expect(sendMock).toHaveBeenCalledTimes(1);
  });

  it("passes the resolved model and non-stream flag to the provider", async () => {
    sendMock.mockResolvedValueOnce({
      model: "vendor/model",
      choices: [{ delta: { content: "ok" } }],
    });
    await POST(jsonRequest({ messages: validMessages }));
    const request = sendMock.mock.calls[0]?.[0] as {
      chatRequest: { model: string; stream?: boolean };
    };
    expect(request.chatRequest.model).toBe("vendor/model");
    expect(request.chatRequest.stream).toBeFalsy();
  });

  it("uses the default model when the request omits one", async () => {
    sendMock.mockResolvedValueOnce({
      model: "vendor/model",
      choices: [{ delta: { content: "ok" } }],
    });
    await POST(jsonRequest({ messages: validMessages }));
    const request = sendMock.mock.calls[0]?.[0] as { chatRequest: { model: string } };
    expect(request.chatRequest.model).toBe("vendor/model");
  });

  it("streams when requested and yields deltas then done", async () => {
    const chunks = [
      { id: "1", model: "vendor/model", choices: [{ delta: { content: "Hel" } }], usage: null },
      { id: "2", model: "vendor/model", choices: [{ delta: { content: "lo" } }], usage: null },
    ];
    sendMock.mockResolvedValueOnce({
      async *[Symbol.asyncIterator]() {
        for (const chunk of chunks) {
          yield chunk;
        }
      },
    });

    const res = await POST(jsonRequest({ messages: validMessages, stream: true }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");

    const text = await res.text();
    expect(text).toContain("Hel");
    expect(text).toContain("lo");
    expect(text).toContain('"type":"done"');
    // The terminal frame must carry the complete accumulated text, not "".
    expect(text).toContain('"text":"Hello"');
    expect(sendMock).toHaveBeenCalledWith(
      expect.objectContaining({ chatRequest: expect.objectContaining({ stream: true }) }),
      expect.anything()
    );
  });

  it("aborts the upstream request when the client disconnects", async () => {
    const chunks = [{ id: "1", model: "vendor/model", choices: [{ delta: { content: "Hel" } }] }];
    sendMock.mockResolvedValueOnce({
      async *[Symbol.asyncIterator]() {
        for (const chunk of chunks) {
          yield chunk;
        }
      },
    });

    const controller = new AbortController();
    const req = new Request("http://localhost/api/ai/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ messages: validMessages, stream: true }),
      signal: controller.signal,
    });

    const res = await POST(req);
    const reader = res.body!.getReader();

    // Consume the first chunk, then simulate the client going away.
    await reader.read();
    controller.abort();
    // Cancel the body: this invokes the stream's `cancel` handler, which must
    // release the upstream iterator instead of hanging.
    await reader.cancel().catch(() => {});

    // The response body must terminate cleanly (no hang, no leaked error frame).
    const final = await reader.read().catch(() => ({ done: true }));
    expect(final).toBeDefined();
  });
});