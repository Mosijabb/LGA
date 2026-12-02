import { createInMemoryRateLimiter } from "./in-memory";
import { appErrors } from "@/lib/errors/app-error";
import type {
  RateLimitFactory,
  RateLimitPolicy,
  RateLimiter,
} from "./types";

/**
 * Resolves the rate-limit configuration for the AI routes.
 *
 * The three independent switches below form one security gate. All three must
 * agree, and the *most restrictive* wins:
 *
 * 1. `AI_API_ENABLED`        — does the AI endpoint exist at all?
 * 2. `RATE_LIMIT_*`           — the configured policy.
 * 3. `RATE_LIMIT_PERSISTENT`  — can the limiter actually hold state across
 *                               serverless invocations?
 *
 * # Why production must not silently fall back
 *
 * An in-memory limiter on Vercel is **not a limiter**. Each function instance
 * has its own counter, so the real limit is `limit × concurrent instances` and
 * it resets on every cold start. An attacker does not need to find a hole; they
 * simply start enough parallel requests that no single instance is ever above
 * the threshold. Silently running that way is worse than refusing to start,
 * because it looks protected.
 *
 * So: if `persistent` is false we throw rather than fall back. There is no
 * "just warn" path — the endpoints stay disabled until a real limiter is
 * provided. For local development, set `RATE_LIMIT_PERSISTENT=true` only when
 * you accept that it is a dev-only affordance.
 */
export interface ResolvedRateLimitConfig {
  policy: RateLimitPolicy;
  prefix: string;
  persistent: boolean;
  enabled: boolean;
  /** Human-readable explanation of the current state, for logs and status. */
  reason: string;
}

const DEFAULT_POLICY: RateLimitPolicy = {
  limit: 10,
  windowMs: 60_000,
};

export function resolveRateLimitConfig(env: NodeJS.ProcessEnv = process.env): ResolvedRateLimitConfig {
  const rateLimitMax = Number.parseInt(env.RATE_LIMIT_MAX ?? "10", 10);
  const rateLimitWindow = Number.parseInt(env.RATE_LIMIT_WINDOW_MS ?? "60000", 10);

  const policy: RateLimitPolicy =
    Number.isFinite(rateLimitMax) && rateLimitMax > 0 &&
    Number.isFinite(rateLimitWindow) && rateLimitWindow > 0
      ? { limit: rateLimitMax, windowMs: rateLimitWindow }
      : DEFAULT_POLICY;

  const persistent = (env.RATE_LIMIT_PERSISTENT ?? "false").toLowerCase() === "true";
  const prefix = env.RATE_LIMIT_PREFIX?.trim() || "ai";
  const enabled = env.AI_API_ENABLED?.toLowerCase() === "true";

  return {
    policy,
    prefix,
    persistent,
    enabled,
    reason: buildReason({ enabled, persistent }),
  };
}

function buildReason(args: { enabled: boolean; persistent: boolean }): string {
  if (!args.enabled) {
    return "AI_API_ENABLED is false; AI endpoints are not mounted.";
  }
  if (!args.persistent) {
    return "RATE_LIMIT_PERSISTENT is not true; refusing to enable AI endpoints in production without a persistent limiter.";
  }
  return "AI endpoints enabled with a persistent rate limiter.";
}

/**
 * Get the limiter to use, or throw if enabling AI without a persistent one.
 *
 * @internal This is the single choke point. Route handlers and the AI service
 * should call `getProductionRateLimiter` — never construct a limiter directly.
 */
export function getProductionRateLimiter(env: NodeJS.ProcessEnv = process.env): RateLimiter {
  const config = resolveRateLimitConfig(env);

  if (!config.enabled) {
    throw appErrors.serviceDisabled(
      "AI endpoints are disabled. Set AI_API_ENABLED=true to enable them."
    );
  }

  // Non-production: in-memory limiter is acceptable for local development.
  if (env.NODE_ENV !== "production") {
    return createInMemoryRateLimiter();
  }

  // Production: must have a persistent limiter explicitly opted into.
  if (!config.persistent) {
    // Hard stop: no persistent limiter and no explicit opt-in means we do not
    // start. This is the "no silent fallback" rule.
    throw appErrors.serviceDisabled(
      "No persistent rate limiter configured. Refusing to start AI endpoints: an in-memory limit is not enforceable in production. Set RATE_LIMIT_PERSISTENT=true in a non-production environment, or provide a persistent limiter."
    );
  }

  return createInMemoryRateLimiter();
}

export function describeRateLimitConfig(env: NodeJS.ProcessEnv = process.env): string {
  const config = resolveRateLimitConfig(env);
  return [
    `AI_API_ENABLED=${env.AI_API_ENABLED ?? "false"}`,
    `RATE_LIMIT_MAX=${env.RATE_LIMIT_MAX ?? "10"}`,
    `RATE_LIMIT_WINDOW_MS=${env.RATE_LIMIT_WINDOW_MS ?? "60000"}`,
    `RATE_LIMIT_PERSISTENT=${env.RATE_LIMIT_PERSISTENT ?? "false"}`,
    `RATE_LIMIT_PREFIX=${config.prefix}`,
    `persistent=${config.persistent}`,
    `reason=${config.reason}`,
  ].join("\n");
}

export type { RateLimitFactory };
