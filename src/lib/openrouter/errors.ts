import "server-only";

import { AppError, appErrors } from "@/lib/errors/app-error";
import { ERROR_CODES } from "@/lib/errors/error-codes";

/**
 * The subset of the SDK's error surface this module depends on.
 *
 * We deliberately do not `import type { OpenRouterError }` here: the SDK's
 * error classes are runtime values with a specific shape (`statusCode`, `body`,
 * `headers`), and matching them structurally lets us normalize without pulling
 * the whole class hierarchy into the module graph.
 */
export interface NormalizedOpenRouterErrorInput {
  /** HTTP status returned by OpenRouter, when the call reached it. */
  statusCode?: number;
  /** Raw response body, when the SDK surfaced one. May contain provider details. */
  body?: string | null;
  /** Any other thrown value (fetch failure, abort, timeout, config error). */
  cause?: unknown;
  /** Whether the request was aborted by the caller rather than by the provider. */
  aborted?: boolean;
}

/** Set of HTTP statuses that mean "the provider is the problem, not us". */
const PROVIDER_ERROR_STATUS = new Set([401, 403, 408, 429, 500, 502, 503, 504]);

/**
 * Normalize any thrown value from an OpenRouter call into an `AppError`.
 *
 * The normalized error:
 *  - never carries the raw provider body in its `message`,
 *  - maps 401 → unauthenticated (provider rejected the key),
 *  - maps 402/429 → rate limit or a distinct "insufficient credit" path,
 *  - maps 400/404 with a model-shaped message → invalid model,
 *  - maps abort/timeout → request timeout,
 *  - maps everything else → upstream error,
 *  - retains the raw provider text only on `cause` for server-side logging.
 *
 * @internal The `cause` field is for logs. It must never be serialized.
 */
export function normalizeOpenRouterError(
  error: NormalizedOpenRouterErrorInput
): AppError {
  const { statusCode, body, cause, aborted = false } = error;

  if (aborted) {
    return appErrors.requestTimeout("The request was aborted.");
  }

  const timeoutHint = isTimeout(cause);
  if (timeoutHint) {
    return appErrors.requestTimeout("The request timed out.");
  }

  if (statusCode === undefined) {
    // Never reached the provider: DNS, TLS, fetch wrapper, invalid request.
    if (isConfigError(cause)) {
      return new AppError({
        code: ERROR_CODES.VALIDATION_ERROR,
        message: "The AI service is not configured correctly.",
        cause,
        expose: false,
      });
    }
    return appErrors.upstream("The AI service did not respond.", cause);
  }

  if (statusCode === 401) {
    return appErrors.unauthenticated();
  }

  // 402 = provider rejects for insufficient credit; treat as an upstream
  // problem with a distinct message rather than a client rate limit.
  if (statusCode === 402) {
    return appErrors.upstream(
      "The AI service has run out of credits. Please contact your administrator."
    );
  }

  if (statusCode === 429) {
    return appErrors.rateLimit("Too many AI requests. Please wait a moment and try again.");
  }

  if (statusCode === 400) {
    // A bad model ID is a client error with an actionable message.
    if (isModelRejection(body)) {
      return appErrors.invalidModel();
    }
    return appErrors.upstream("The provider rejected the request.", cause);
  }

  if (statusCode === 404) {
    return appErrors.notFound("The requested model or resource was not found.");
  }

  if (statusCode === 403) {
    return new AppError({
      code: ERROR_CODES.FORBIDDEN,
      message: "Your account is not permitted to use this model.",
      cause,
    });
  }

  if (statusCode === 500 || statusCode === 502 || statusCode === 503 || statusCode === 504) {
    return appErrors.upstream("The provider is currently unavailable.", cause);
  }

  if (PROVIDER_ERROR_STATUS.has(statusCode)) {
    return appErrors.upstream("The provider returned an unexpected error.", cause);
  }

  return appErrors.upstream("The provider returned an unexpected error.", cause);
}

/**
 * Build an `AppError` from a caught value thrown by the SDK call.
 *
 * @param error The caught value.
 * @param aborted Whether the caller aborted the request.
 */
export function fromCaughtError(error: unknown, aborted = false): AppError {
  if (error instanceof AppError) {
    return error;
  }

  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>;
    const statusCode =
      typeof record.statusCode === "number"
        ? record.statusCode
        : typeof record.status === "number"
          ? record.status
          : undefined;

    let body: string | null = null;
    const candidate = record.body ?? record.responseBody ?? record.message;
    if (typeof candidate === "string" && candidate.length > 0) {
      body = candidate.slice(0, 4_000);
    } else if (candidate && typeof candidate === "object") {
      // Some SDK versions nest the payload.
      body = JSON.stringify(candidate).slice(0, 4_000);
    }

    return normalizeOpenRouterError({ statusCode, body, cause: error, aborted });
  }

  return normalizeOpenRouterError({ cause: error, aborted });
}

/** True when the value looks like a timeout error from the fetch layer. */
function isTimeout(error: unknown): boolean {
  if (!error) {
    return false;
  }
  if (error instanceof Error) {
    return (
      /timeout|timed out|ETIMEDOUT/i.test(error.name) ||
      /timeout|timed out/i.test(error.message)
    );
  }
  return false;
}

/** True when the value looks like an authentication/config error. */
function isConfigError(error: unknown): boolean {
  if (error instanceof Error) {
    return /api key|apiKey|OPENROUTER/i.test(error.message);
  }
  return false;
}

/**
 * Best-effort detection of a model-rejection message in a provider body.
 *
 * Matching on prose is inherently fragile, which is exactly why this only ever
 * produces an *actionable* message ("choose another model") and never a raw
 * echo of the body.
 */
function isModelRejection(body: string | null | undefined): boolean {
  if (!body) {
    return false;
  }
  // OpenRouter phrases an unknown-model error in a few ways. Match the common
  // shapes but never echo the body back to the caller.
  return (
    /model not found/i.test(body) ||
    /model .*not found/i.test(body) ||
    /invalid model/i.test(body) ||
    /unknown model/i.test(body) ||
    /does not have any models/i.test(body) ||
    /model id .* (invalid|unknown)/i.test(body)
  );
}
