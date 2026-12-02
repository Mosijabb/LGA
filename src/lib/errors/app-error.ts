import {
  DEFAULT_HTTP_STATUS,
  DEFAULT_MESSAGES,
  ERROR_CODES,
  type ErrorCode,
} from "@/lib/errors/error-codes";

/**
 * A structured, safe-to-expose application error.
 *
 * This is the type every error in the app is normalized to before it crosses a
 * boundary (route handler → client response, or thrown → logged). Anything
 * thrown that is not an `AppError` is treated as `INTERNAL_ERROR`, so a raw
 * provider exception can never reach a client response.
 *
 * @remarks
 * `isInternal` marks errors whose `message` must never be shown to a user;
 * those carry only a generic message plus an opaque reference for support.
 */
export interface AppErrorOptions {
  code: ErrorCode;
  /** User-facing text. Defaults to the canonical message for `code`. */
  message?: string;
  /** Optional cause, used for logging only. Never serialized to clients. */
  cause?: unknown;
  /** Additional machine-readable details (field paths, etc.). */
  details?: Record<string, unknown>;
  /** HTTP status override. Defaults to the code's canonical status. */
  status?: number;
  /** When true, `message` is replaced by a generic one for external exposure. */
  expose?: boolean;
  /** Correlation id (e.g. the request id) surfaced in logs and on internal errors. */
  requestId?: string;
}

/**
 * Create an `AppError`. Prefers the module-level helpers; exported here for
 * direct construction in code that already has a code and message.
 */
export class AppError extends Error {
  declare readonly code: ErrorCode;
  declare readonly status: number;
  declare readonly cause?: unknown;
  declare readonly details?: Record<string, unknown>;
  /** When true, `message` is a generic fallback and must not leak specifics. */
  declare readonly isInternal: boolean;
  /** Correlation id, if the caller supplied one. */
  declare readonly requestId?: string;

  constructor(options: AppErrorOptions) {
    const { code, message, cause, details, status, expose = false, requestId } = options;
    const base = DEFAULT_MESSAGES[code];
    const generic = code === ERROR_CODES.INTERNAL_ERROR ? DEFAULT_MESSAGES[ERROR_CODES.INTERNAL_ERROR] : base;

    super(message ?? base);

    // `declare` fields require assignment through defineProperty; `name` in
    // particular is not a writable declared property, so define it directly.
    Object.defineProperty(this, "name", {
      value: "AppError",
      enumerable: false,
      configurable: true,
      writable: true,
    });

    this.code = code;
    this.status = status ?? DEFAULT_HTTP_STATUS[code];
    this.cause = cause;
    this.details = details;
    this.requestId = requestId;
    // Any error whose code is INTERNAL_ERROR is internal by definition, and
    // `expose` additionally forces a generic message. Never trust a caller to
    // remember to set `expose`.
    this.isInternal = expose || code === ERROR_CODES.INTERNAL_ERROR;
    if (this.isInternal && !message) {
      this.message = generic;
    }
  }
}

// ---------------------------------------------------------------------------
// Constructors
// ---------------------------------------------------------------------------

export const appErrors = {
  validation: (message?: string, details?: Record<string, unknown>) =>
    new AppError({ code: ERROR_CODES.VALIDATION_ERROR, message, details }),
  notFound: (message?: string) => new AppError({ code: ERROR_CODES.NOT_FOUND, message }),
  unauthenticated: (message?: string) =>
    new AppError({ code: ERROR_CODES.UNAUTHENTICATED, message }),
  forbidden: (message?: string) => new AppError({ code: ERROR_CODES.FORBIDDEN, message }),
  rateLimit: (message?: string) =>
    new AppError({ code: ERROR_CODES.RATE_LIMIT_EXCEEDED, message }),
  upstream: (message?: string, cause?: unknown) =>
    new AppError({ code: ERROR_CODES.UPSTREAM_ERROR, message, cause }),
  invalidModel: (message?: string) =>
    new AppError({ code: ERROR_CODES.INVALID_MODEL, message }),
  payloadTooLarge: (message?: string) =>
    new AppError({ code: ERROR_CODES.PAYLOAD_TOO_LARGE, message }),
  requestTimeout: (message?: string) =>
    new AppError({ code: ERROR_CODES.REQUEST_TIMEOUT, message }),
  serviceDisabled: (message?: string) =>
    new AppError({ code: ERROR_CODES.SERVICE_DISABLED, message }),
  internal: (cause?: unknown) => new AppError({ code: ERROR_CODES.INTERNAL_ERROR, cause, expose: true }),
} as const;

// ---------------------------------------------------------------------------
// Normalization
// ---------------------------------------------------------------------------

/**
 * Normalize any thrown value into a safe, structured error.
 *
 * - `AppError` instances pass through unchanged.
 * - Everything else becomes `INTERNAL_ERROR` with a generic message; the
 *   original value is retained on `cause` for logging only.
 */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }
  return new AppError({ code: ERROR_CODES.INTERNAL_ERROR, cause: error, expose: true });
}

/**
 * Safely read a `code` off any unknown value, falling back to `null`.
 * Used where a plain string (not an `AppError`) must be interpreted.
 */
export function getErrorCode(error: unknown): ErrorCode | null {
  if (error instanceof AppError) {
    return error.code;
  }
  return null;
}
