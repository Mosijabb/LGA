/**
 * Barrel for the AI rate-limiting layer.
 *
 * Consumers should use `getProductionRateLimiter` (the only safe entry point)
 * rather than constructing a `RateLimiter` directly.
 */
export { InMemoryRateLimiter, createInMemoryRateLimiter } from "./in-memory";
export { UpstashRateLimiter, upstashConfigFromEnv } from "./upstash";
export {
  describeRateLimitConfig,
  getProductionRateLimiter,
  resetRateLimitersForTests,
  resolveRateLimitConfig,
  type ResolvedRateLimitConfig,
} from "./config";
export type {
  RateLimitFactory,
  RateLimitPolicy,
  RateLimitResult,
  RateLimiter,
  RateLimitSubject,
} from "./types";
