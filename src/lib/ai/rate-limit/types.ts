/**
 * The only contract the AI layer needs from a rate limiter.
 *
 * The template ships an in-memory implementation that is correct for local
 * development and tests, and explicitly does NOT qualify for production: a
 * serverless function has no persistent state between invocations, so an
 * in-memory counter resets on every cold start and never sees traffic from
 * other instances.
 *
 * Production deployments must provide a persistent implementation (Redis,
 * Upstash, a database table, a WAF rule, etc.) through the factory below.
 * Without one, the AI endpoints stay disabled rather than silently
 * unprotected — there is no effective-fallback path.
 */

/** Identity of the caller a limit is applied to. */
export type RateLimitSubject =
  | { type: "ip"; value: string }
  | { type: "api-key"; value: string }
  | { type: "user"; value: string }
  | { type: "global"; value: "anonymous" };

/** A window of time and the number of hits allowed inside it. */
export interface RateLimitPolicy {
  /** Maximum hits allowed in `windowMs`. */
  limit: number;
  /** Rolling window length in milliseconds. */
  windowMs: number;
}

/** The outcome of a check, including the remaining budget. */
export interface RateLimitResult {
  allowed: boolean;
  /** Hits already recorded against the subject in this window. */
  used: number;
  /** Hits remaining in the current window. */
  remaining: number;
  /** Unix ms timestamp at which the current window resets. */
  resetAt: number;
  /** True when the limit has been hit. */
  limited: boolean;
}

export interface RateLimiter {
  /**
   * Check-and-record a hit for a subject under a policy.
   *
   * Implementations MUST be atomic: the check and the increment must happen
   * together, or concurrent requests can both read the same `remaining` and
   * both be allowed through.
   */
  hit(subject: RateLimitSubject, policy: RateLimitPolicy): Promise<RateLimitResult>;

  /** Remove all counters for a subject (e.g. on logout or a key rotation). */
  reset(subject: RateLimitSubject): Promise<void>;

  /** Remove all counters. Used by tests only. */
  resetAll?(): Promise<void>;
}

/** The single factory point for the limiter used by the AI routes. */
export interface RateLimitFactory {
  create(): RateLimiter;
}

/** The production gate. AI routes refuse to start without it. */
export interface RateLimitConfig {
  /** Policy applied per subject. */
  policy: RateLimitPolicy;
  /** Key prefix stored in the limiter (namespacing + debugging). */
  prefix: string;
  /**
   * When false the AI endpoints MUST be disabled, even if the flag below is
   * on. There is no effective in-memory production limiter.
   */
  persistent: boolean;
}
