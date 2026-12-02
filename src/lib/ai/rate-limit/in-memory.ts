import type {
  RateLimitPolicy,
  RateLimitResult,
  RateLimiter,
  RateLimitSubject,
} from "./types";

interface Counter {
  count: number;
  windowStart: number;
}

/**
 * In-memory limiter for local development and automated tests only.
 *
 * ## Why this must not be used in production
 *
 * - **State is per-process.** A serverless function is a fresh process on a
 *   cold start, and it runs on many instances. Each instance starts with an
 *   empty counter, so the effective limit is `limit × instances` and resets
 *   unpredictably.
 * - **It leaks state.** Counters for IPs and API keys accumulate forever with
 *   no eviction.
 * - **It is not shared.** Two parallel requests on two instances cannot see
 *   each other's hits, so the limit is not enforced.
 *
 * Because of this, the AI routes refuse to enable themselves in production
 * unless a persistent `RateLimiter` is injected. See `rate-limit-config.ts`.
 *
 * @internal
 */
export class InMemoryRateLimiter implements RateLimiter {
  private counters = new Map<string, Counter>();

  constructor(
    private readonly clock: () => number = Date.now,
    private readonly maxTrackedSubjects = 10_000
  ) {}

  async hit(subject: RateLimitSubject, policy: RateLimitPolicy): Promise<RateLimitResult> {
    this.sweepExpired();

    const key = this.key(subject);
    const now = this.clock();
    let entry = this.counters.get(key);

    if (!entry || entry.windowStart + policy.windowMs <= now) {
      entry = { count: 0, windowStart: now };
      this.ensureCapacity(key);
    }

    entry.count += 1;
    this.counters.set(key, entry);

    const resetAt = entry.windowStart + policy.windowMs;
    const used = entry.count;
    const remaining = Math.max(0, policy.limit - used);
    const allowed = used <= policy.limit;

    return { allowed, used, remaining, resetAt, limited: !allowed };
  }

  async reset(subject: RateLimitSubject): Promise<void> {
    this.counters.delete(this.key(subject));
  }

  async resetAll(): Promise<void> {
    this.counters.clear();
  }

  /** Number of live counters (useful for tests and diagnostics). */
  size(): number {
    return this.counters.size;
  }

  private key(subject: RateLimitSubject): string {
    return `${subject.type}:${subject.value}`;
  }

  private ensureCapacity(key: string): void {
    if (this.counters.size >= this.maxTrackedSubjects) {
      // Evict the oldest window rather than growing without bound. The
      // in-memory limiter is a dev/test convenience; this keeps it from
      // consuming memory indefinitely during a long test run.
      const oldest = this.oldestKey();
      if (oldest !== undefined) {
        this.counters.delete(oldest);
      }
    }
    if (this.counters.size >= this.maxTrackedSubjects) {
      this.counters.delete(key);
    }
  }

  private oldestKey(): string | undefined {
    let oldest: string | undefined;
    let oldestStart = Number.POSITIVE_INFINITY;
    for (const [key, counter] of this.counters) {
      if (counter.windowStart < oldestStart) {
        oldestStart = counter.windowStart;
        oldest = key;
      }
    }
    return oldest;
  }

  private sweepExpired(): void {
    const now = this.clock();
    for (const [key, counter] of this.counters) {
      if (counter.windowStart + 3_600_000 < now) {
        this.counters.delete(key);
      }
    }
  }
}

export function createInMemoryRateLimiter(): RateLimiter {
  return new InMemoryRateLimiter();
}
