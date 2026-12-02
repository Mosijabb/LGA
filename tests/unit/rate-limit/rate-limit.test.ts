import { beforeEach, describe, expect, it } from "vitest";

import {
  InMemoryRateLimiter,
  createInMemoryRateLimiter,
  getProductionRateLimiter,
  resolveRateLimitConfig,
} from "@/lib/ai/rate-limit";

function env(overrides: Record<string, string | undefined> = {}): NodeJS.ProcessEnv {
  return {
    NODE_ENV: "production",
    AI_API_ENABLED: "true",
    RATE_LIMIT_MAX: "5",
    RATE_LIMIT_WINDOW_MS: "1000",
    RATE_LIMIT_PERSISTENT: "true",
    ...overrides,
  } as NodeJS.ProcessEnv;
}

describe("InMemoryRateLimiter", () => {
  let limiter: InMemoryRateLimiter;

  beforeEach(() => {
    limiter = new InMemoryRateLimiter(() => 0);
  });

  const policy = { limit: 3, windowMs: 10_000 };
  const subject = { type: "ip" as const, value: "1.2.3.4" };

  it("allows up to the limit", async () => {
    for (let i = 0; i < 3; i += 1) {
      const result = await limiter.hit(subject, policy);
      expect(result.allowed).toBe(true);
    }
  });

  it("denies beyond the limit", async () => {
    for (let i = 0; i < 3; i += 1) {
      await limiter.hit(subject, policy);
    }
    const result = await limiter.hit(subject, policy);
    expect(result.allowed).toBe(false);
    expect(result.limited).toBe(true);
    expect(result.remaining).toBe(0);
  });

  it("tracks per-subject state independently", async () => {
    for (let i = 0; i < 3; i += 1) {
      await limiter.hit(subject, policy);
    }
    const other = await limiter.hit({ type: "ip", value: "5.6.7.8" }, policy);
    expect(other.allowed).toBe(true);
  });

  it("enforces the window and resets", async () => {
    let clock = 0;
    const windowed = new InMemoryRateLimiter(() => clock);
    const resetPolicy = { limit: 1, windowMs: 1000 };
    const first = await windowed.hit(subject, resetPolicy);
    expect(first.allowed).toBe(true);
    const second = await windowed.hit(subject, resetPolicy);
    expect(second.allowed).toBe(false);

    clock = 1001;
    const afterWindow = await windowed.hit(subject, resetPolicy);
    expect(afterWindow.allowed).toBe(true);
  });

  it("reset clears a subject's counter", async () => {
    for (let i = 0; i < 3; i += 1) {
      await limiter.hit(subject, policy);
    }
    await limiter.reset(subject);
    const fresh = await limiter.hit(subject, policy);
    expect(fresh.used).toBe(1);
  });

  it("resetAll clears everything", async () => {
    for (let i = 0; i < 3; i += 1) {
      await limiter.hit(subject, policy);
    }
    await limiter.resetAll();
    expect(limiter.size()).toBe(0);
  });

  it("exposes a factory that returns a working limiter", async () => {
    const factory = createInMemoryRateLimiter();
    const result = await factory.hit(subject, policy);
    expect(result.allowed).toBe(true);
  });
});

describe("resolveRateLimitConfig", () => {
  it("applies defaults when unset", () => {
    const config = resolveRateLimitConfig({ NODE_ENV: "production" } as NodeJS.ProcessEnv);
    expect(config.policy).toEqual({ limit: 10, windowMs: 60_000 });
    expect(config.prefix).toBe("ai");
    expect(config.persistent).toBe(false);
    expect(config.enabled).toBe(false);
  });

  it("honours explicit values", () => {
    const config = resolveRateLimitConfig(env());
    expect(config.policy).toEqual({ limit: 5, windowMs: 1000 });
    expect(config.persistent).toBe(true);
    expect(config.enabled).toBe(true);
  });

  it("clamps a bad max to the default", () => {
    const config = resolveRateLimitConfig({ RATE_LIMIT_MAX: "abc" } as NodeJS.ProcessEnv);
    expect(config.policy.limit).toBe(10);
  });

  it("prefers an explicit prefix", () => {
    const config = resolveRateLimitConfig({ RATE_LIMIT_PREFIX: "foo" } as NodeJS.ProcessEnv);
    expect(config.prefix).toBe("foo");
  });
});

describe("getProductionRateLimiter", () => {
  it("refuses production without a persistent limiter", () => {
    expect(() =>
      getProductionRateLimiter(env({ AI_API_ENABLED: "true", RATE_LIMIT_PERSISTENT: "false" }))
    ).toThrow(/persistent rate limiter/);
  });

  it("allows with a persistent limiter", () => {
    expect(() => getProductionRateLimiter(env())).not.toThrow();
  });

  it("honours the explicit dev opt-in", () => {
    expect(() =>
      getProductionRateLimiter(
        env({ NODE_ENV: "development", AI_ALLOW_IN_MEMORY_DEV_FALLBACK: "true" })
      )
    ).not.toThrow();
  });

  it("refuses when the AI API is disabled", () => {
    expect(() =>
      getProductionRateLimiter(env({ AI_API_ENABLED: "false" }))
    ).toThrow(/disabled/);
  });

  it("refuses in production when neither flag is set", () => {
    expect(() =>
      getProductionRateLimiter({
        NODE_ENV: "production",
        AI_API_ENABLED: "true",
      } as NodeJS.ProcessEnv)
    ).toThrow(/persistent rate limiter/);
  });

  it("refuses when the API is disabled even in development", () => {
    expect(() => getProductionRateLimiter({} as NodeJS.ProcessEnv)).toThrow(/disabled/);
  });
});