/**
 * Barrel for the AI rate-limiting layer.
 *
 * Consumers should use `getProductionRateLimiter` (the only safe entry point)
 * rather than constructing a `RateLimiter` directly.
 */
export { InMemoryRateLimiter, createInMemoryRateLimiter } from "./in-memory";
export {
  describeRateLimitConfig,
  getProductionRateLimiter,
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
