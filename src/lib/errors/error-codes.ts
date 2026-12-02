/**
 * The single source of truth for machine-readable error codes.
 *
 * These codes travel from the server to the client unchanged, so the client
 * can map them to the right UI (inline form error, toast, redirect, ...) and
 * log them consistently. Human-readable text is a *separate* concern and lives
 * in the message fields below — never derived from a code at render time.
 */

export const ERROR_CODES = {
  /** A request failed Zod validation. HTTP 400. */
  VALIDATION_ERROR: "VALIDATION_ERROR",
  /** The endpoint could not find the requested resource. HTTP 404. */
  NOT_FOUND: "NOT_FOUND",
  /** The caller is not authenticated. HTTP 401. */
  UNAUTHENTICATED: "UNAUTHENTICATED",
  /** The caller lacks permission for the resource. HTTP 403. */
  FORBIDDEN: "FORBIDDEN",
  /** An AI request hit a rate limit. HTTP 429. */
  RATE_LIMIT_EXCEEDED: "RATE_LIMIT_EXCEEDED",
  /** An upstream (e.g. OpenRouter) call failed. HTTP 502 / 504. */
  UPSTREAM_ERROR: "UPSTREAM_ERROR",
  /** The upstream provider rejected the model ID against its allowlist. HTTP 400. */
  INVALID_MODEL: "INVALID_MODEL",
  /** A request exceeded a configured size or token limit. HTTP 413. */
  PAYLOAD_TOO_LARGE: "PAYLOAD_TOO_LARGE",
  /** The client aborted / the request timed out. HTTP 499 / 504. */
  REQUEST_TIMEOUT: "REQUEST_TIMEOUT",
  /** The feature is disabled by configuration. HTTP 503. */
  SERVICE_DISABLED: "SERVICE_DISABLED",
  /** Unexpected internal failure. Never exposes internals. HTTP 500. */
  INTERNAL_ERROR: "INTERNAL_ERROR",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export const DEFAULT_HTTP_STATUS: Record<ErrorCode, number> = {
  [ERROR_CODES.VALIDATION_ERROR]: 400,
  [ERROR_CODES.INVALID_MODEL]: 400,
  [ERROR_CODES.PAYLOAD_TOO_LARGE]: 413,
  [ERROR_CODES.UNAUTHENTICATED]: 401,
  [ERROR_CODES.FORBIDDEN]: 403,
  [ERROR_CODES.NOT_FOUND]: 404,
  [ERROR_CODES.RATE_LIMIT_EXCEEDED]: 429,
  [ERROR_CODES.SERVICE_DISABLED]: 503,
  [ERROR_CODES.UPSTREAM_ERROR]: 502,
  [ERROR_CODES.REQUEST_TIMEOUT]: 504,
  [ERROR_CODES.INTERNAL_ERROR]: 500,
} as const;

/**
 * Safe, user-facing messages for each code.
 *
 * These are deliberately generic. They never include the reason text of a
 * provider call, a stack trace, or anything derived from internal state.
 */
export const DEFAULT_MESSAGES: Record<ErrorCode, string> = {
  [ERROR_CODES.VALIDATION_ERROR]: "Please check your input and try again.",
  [ERROR_CODES.INVALID_MODEL]: "That model is not available. Please choose another.",
  [ERROR_CODES.PAYLOAD_TOO_LARGE]: "That request is too large. Please shorten it.",
  [ERROR_CODES.UNAUTHENTICATED]: "You are not signed in. Please sign in again.",
  [ERROR_CODES.FORBIDDEN]: "You do not have permission to do that.",
  [ERROR_CODES.NOT_FOUND]: "We couldn't find that.",
  [ERROR_CODES.RATE_LIMIT_EXCEEDED]:
    "Too many requests. Please wait a moment and try again.",
  [ERROR_CODES.SERVICE_DISABLED]: "That feature is not available right now.",
  [ERROR_CODES.UPSTREAM_ERROR]:
    "That service is having trouble right now. Please try again in a moment.",
  [ERROR_CODES.REQUEST_TIMEOUT]:
    "That took too long. Please try again.",
  [ERROR_CODES.INTERNAL_ERROR]: "Something went wrong. Please try again.",
} as const;

export type DefaultErrorCode = keyof typeof DEFAULT_MESSAGES;
