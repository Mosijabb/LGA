import { createHash } from "node:crypto";

import { AppError } from "@/lib/errors/app-error";
import { ERROR_CODES } from "@/lib/errors/error-codes";

import type { RateLimitPolicy, RateLimitResult, RateLimiter, RateLimitSubject } from "./types";

/**
 * Persistent rate limiter on Upstash Redis, via its REST API and plain `fetch`
 * (no SDK dependency).
 *
 * Algorithm: fixed window per subject. One MULTI/EXEC transaction
 * (`/multi-exec`) runs `SET key 0 PX <window> NX` (creates the counter with its
 * expiry only if it does not exist), `INCR key` and `PTTL key`. `INCR` is atomic
 * on the server, so concurrent requests on any number of serverless instances
 * see one shared count, which is what makes the limit enforceable; the window
 * ends when the key expires.
 *
 * Subject values (IPs, user ids, API keys) are hashed before they become part
 * of a Redis key, so no raw identifier or credential is stored.
 *
 * Failure policy: fail CLOSED. If Upstash cannot be reached or answers with an
 * error, `hit` throws a 503 SERVICE_DISABLED AppError instead of letting the
 * (paid) AI request through unmetered.
 */
export interface UpstashRateLimiterOptions {
  url: string;
  token: string;
  prefix?: string;
  timeoutMs?: number;
  clock?: () => number;
  fetchImpl?: typeof fetch;
}

type UpstashReply = Array<{ result?: unknown; error?: string }>;

export class UpstashRateLimiter implements RateLimiter {
  private readonly url: string;
  private readonly token: string;
  private readonly prefix: string;
  private readonly timeoutMs: number;
  private readonly clock: () => number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: UpstashRateLimiterOptions) {
    this.url = options.url.replace(/\/+$/, "");
    this.token = options.token;
    this.prefix = options.prefix ?? "ai";
    this.timeoutMs = options.timeoutMs ?? 2_000;
    this.clock = options.clock ?? Date.now;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async hit(subject: RateLimitSubject, policy: RateLimitPolicy): Promise<RateLimitResult> {
    const key = this.key(subject);
    const reply = await this.command("/multi-exec", [
      ["SET", key, "0", "PX", String(policy.windowMs), "NX"],
      ["INCR", key],
      ["PTTL", key],
    ]);
    const used = Number(reply[1]?.result);
    if (!Number.isFinite(used) || used < 1) throw this.unavailable();
    const ttl = Number(reply[2]?.result);
    const resetAt = this.clock() + (Number.isFinite(ttl) && ttl > 0 ? ttl : policy.windowMs);

    const allowed = used <= policy.limit;
    return { allowed, used, remaining: Math.max(0, policy.limit - used), resetAt, limited: !allowed };
  }

  async reset(subject: RateLimitSubject): Promise<void> {
    await this.command("/pipeline", [["DEL", this.key(subject)]]);
  }

  private key(subject: RateLimitSubject): string {
    const hashed = createHash("sha256").update(subject.value).digest("hex").slice(0, 32);
    return `${this.prefix}:rl:${subject.type}:${hashed}`;
  }

  private unavailable(): AppError {
    return new AppError({
      code: ERROR_CODES.SERVICE_DISABLED,
      message: "Rate limiting is temporarily unavailable. Please try again shortly.",
      status: 503,
    });
  }

  private async command(path: string, commands: string[][]): Promise<UpstashReply> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetchImpl(`${this.url}${path}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
        body: JSON.stringify(commands),
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) throw this.unavailable();
      const body = (await res.json()) as unknown;
      // /multi-exec answers { result: [...] }; /pipeline answers [...].
      const list = Array.isArray(body)
        ? body
        : Array.isArray((body as { result?: unknown })?.result)
          ? ((body as { result: unknown[] }).result as UpstashReply)
          : null;
      if (!list || list.some((entry) => (entry as { error?: string })?.error)) throw this.unavailable();
      return list as UpstashReply;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw this.unavailable();
    } finally {
      clearTimeout(timer);
    }
  }
}

/** Upstash REST credentials from the environment, or null when not configured. */
export function upstashConfigFromEnv(env: NodeJS.ProcessEnv): { url: string; token: string } | null {
  const url = env.UPSTASH_REDIS_REST_URL?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token };
}
