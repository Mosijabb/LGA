import { afterEach, describe, expect, it, vi } from "vitest";

import {
  UpstashRateLimiter,
  getProductionRateLimiter,
  resetRateLimitersForTests,
  resolveRateLimitConfig,
} from "@/lib/ai/rate-limit";

/**
 * A tiny in-memory stand-in for the Upstash REST API: it implements exactly the
 * commands the limiter sends (SET NX PX, INCR, PTTL, DEL) so the tests check
 * the wire protocol, not a mock's return values.
 */
function fakeUpstash(options: { status?: number; fail?: boolean } = {}) {
  const store = new Map<string, { value: number; expiresAt: number }>();
  let now = 1_000_000;
  const calls: Array<{ url: string; auth: string | null; body: string[][] }> = [];

  const run = (cmd: string[]) => {
    const [name, key] = cmd as [string, string];
    const entry = store.get(key);
    if (entry && entry.expiresAt <= now) store.delete(key);
    switch (name) {
      case "SET": {
        if (store.has(key)) return { result: null };
        store.set(key, { value: Number(cmd[2]), expiresAt: now + Number(cmd[4]) });
        return { result: "OK" };
      }
      case "INCR": {
        const e = store.get(key) ?? { value: 0, expiresAt: Number.POSITIVE_INFINITY };
        e.value += 1;
        store.set(key, e);
        return { result: e.value };
      }
      case "PTTL": {
        const e = store.get(key);
        return { result: e ? e.expiresAt - now : -2 };
      }
      case "DEL":
        return { result: store.delete(key) ? 1 : 0 };
      default:
        return { error: `ERR unknown command ${name}` };
    }
  };

  const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    if (options.fail) throw new TypeError("fetch failed");
    const body = JSON.parse(String(init?.body)) as string[][];
    calls.push({ url: String(url), auth: new Headers(init?.headers).get("authorization"), body });
    if (options.status && options.status !== 200) return new Response("nope", { status: options.status });
    const results = body.map(run);
    const payload = String(url).endsWith("/multi-exec") ? { result: results } : results;
    return Response.json(payload);
  }) as unknown as typeof fetch;

  return {
    fetchImpl,
    calls,
    store,
    advance: (ms: number) => {
      now += ms;
    },
    clock: () => now,
  };
}

const policy = { limit: 2, windowMs: 60_000 };
const subject = { type: "ip" as const, value: "203.0.113.7" };

describe("UpstashRateLimiter", () => {
  it("counts hits in one shared window and denies above the limit", async () => {
    const fake = fakeUpstash();
    const limiter = new UpstashRateLimiter({ url: "https://x.upstash.io/", token: "tkn", fetchImpl: fake.fetchImpl, clock: fake.clock });

    expect((await limiter.hit(subject, policy)).allowed).toBe(true);
    const second = await limiter.hit(subject, policy);
    expect(second).toMatchObject({ allowed: true, used: 2, remaining: 0 });
    const third = await limiter.hit(subject, policy);
    expect(third).toMatchObject({ allowed: false, limited: true, used: 3 });
    expect(third.resetAt).toBe(fake.clock() + 60_000);
  });

  it("is shared across limiter instances (serverless instances share the store)", async () => {
    const fake = fakeUpstash();
    const a = new UpstashRateLimiter({ url: "https://x.upstash.io", token: "t", fetchImpl: fake.fetchImpl, clock: fake.clock });
    const b = new UpstashRateLimiter({ url: "https://x.upstash.io", token: "t", fetchImpl: fake.fetchImpl, clock: fake.clock });
    await a.hit(subject, policy);
    await b.hit(subject, policy);
    expect((await a.hit(subject, policy)).allowed).toBe(false);
  });

  it("starts a new window after expiry", async () => {
    const fake = fakeUpstash();
    const limiter = new UpstashRateLimiter({ url: "https://x.upstash.io", token: "t", fetchImpl: fake.fetchImpl, clock: fake.clock });
    await limiter.hit(subject, policy);
    await limiter.hit(subject, policy);
    fake.advance(60_001);
    expect((await limiter.hit(subject, policy)).used).toBe(1);
  });

  it("sends one atomic MULTI/EXEC with bearer auth and never a raw subject value in the key", async () => {
    const fake = fakeUpstash();
    const limiter = new UpstashRateLimiter({ url: "https://x.upstash.io/", token: "tkn", prefix: "lga", fetchImpl: fake.fetchImpl, clock: fake.clock });
    await limiter.hit({ type: "api-key", value: "sk-live-secret" }, policy);
    expect(fake.calls).toHaveLength(1);
    const call = fake.calls[0]!;
    expect(call.url).toBe("https://x.upstash.io/multi-exec");
    expect(call.auth).toBe("Bearer tkn");
    expect(call.body.map((c) => c[0])).toEqual(["SET", "INCR", "PTTL"]);
    expect(call.body[0]).toEqual(expect.arrayContaining(["PX", "60000", "NX"]));
    const key = call.body[0]![1]!;
    expect(key.startsWith("lga:rl:api-key:")).toBe(true);
    expect(JSON.stringify(call.body)).not.toContain("sk-live-secret");
  });

  it("reset deletes the subject's counter", async () => {
    const fake = fakeUpstash();
    const limiter = new UpstashRateLimiter({ url: "https://x.upstash.io", token: "t", fetchImpl: fake.fetchImpl, clock: fake.clock });
    await limiter.hit(subject, policy);
    await limiter.hit(subject, policy);
    await limiter.reset(subject);
    expect((await limiter.hit(subject, policy)).used).toBe(1);
  });

  it.each([
    ["network failure", { fail: true }],
    ["HTTP error", { status: 401 }],
  ])("fails closed with a 503 on %s", async (_label, opts) => {
    const fake = fakeUpstash(opts);
    const limiter = new UpstashRateLimiter({ url: "https://x.upstash.io", token: "t", fetchImpl: fake.fetchImpl });
    await expect(limiter.hit(subject, policy)).rejects.toMatchObject({ code: "SERVICE_DISABLED", status: 503 });
  });
});

describe("store selection", () => {
  afterEach(() => resetRateLimitersForTests());

  const upstashEnv = {
    AI_API_ENABLED: "true",
    UPSTASH_REDIS_REST_URL: "https://x.upstash.io",
    UPSTASH_REDIS_REST_TOKEN: "t",
  };

  it("uses Upstash when both variables are set, in production too", () => {
    const env = { NODE_ENV: "production", ...upstashEnv } as unknown as NodeJS.ProcessEnv;
    expect(getProductionRateLimiter(env)).toBeInstanceOf(UpstashRateLimiter);
    expect(resolveRateLimitConfig(env)).toMatchObject({ store: "upstash", persistent: true });
  });

  it("ignores a half-configured Upstash (URL without token)", () => {
    const env = { NODE_ENV: "production", AI_API_ENABLED: "true", UPSTASH_REDIS_REST_URL: "https://x" } as unknown as NodeJS.ProcessEnv;
    expect(resolveRateLimitConfig(env).store).toBe("memory");
    expect(() => getProductionRateLimiter(env)).toThrow(/persistent rate limiter/);
  });

  it("reuses one in-memory limiter per process so hits accumulate", async () => {
    const env = { NODE_ENV: "development", AI_API_ENABLED: "true" } as unknown as NodeJS.ProcessEnv;
    const first = getProductionRateLimiter(env);
    expect(getProductionRateLimiter(env)).toBe(first);
    const p = { limit: 1, windowMs: 60_000 };
    await first.hit(subject, p);
    expect((await getProductionRateLimiter(env).hit(subject, p)).allowed).toBe(false);
  });
});
