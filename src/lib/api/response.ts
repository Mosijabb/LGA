import { NextResponse } from "next/server";

import { toAppError } from "@/lib/errors/app-error";
import { ERROR_CODES } from "@/lib/errors/error-codes";

/**
 * The two wire shapes every API route uses.
 *
 * Success:
 *   { success: true, data: { ... } }
 * Failure:
 *   { success: false, error: { code, message } }
 *
 * `details` and `expose` are intentionally not on the wire shape — they are for
 * server-side logging only and are dropped before serialization.
 */
export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiErrorBody {
  code: string;
  message: string;
}

export interface ApiFailure {
  success: false;
  error: ApiErrorBody;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

/**
 * Serialize an error for the client.
 *
 * Internal failures collapse to a generic message — no stack traces, no
 * provider text, and no internal state beyond the curated message.
 */
export function errorPayload(error: unknown): ApiErrorBody {
  const app = toAppError(error);
  if (app.isInternal) {
    return {
      code: ERROR_CODES.INTERNAL_ERROR,
      message: "Something went wrong. Please try again.",
    };
  }
  return { code: app.code, message: app.message };
}

/**
 * Build a successful JSON response.
 */
export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json<ApiSuccess<T>>({ success: true, data }, init);
}

/**
 * Build a failure JSON response. This is the ONLY `fail` in the app
 * (`@/lib/api/handlers` re-exports it).
 *
 * The body always goes through `errorPayload`, so an internal error (a raw
 * `Error`, or an `AppError` with `isInternal`) is replaced by the generic
 * message even when a caller passes a custom one. The status defaults to the
 * error's own status; pass a number (or a `ResponseInit`) to override it.
 */
export function fail(error: unknown, statusOrInit?: number | ResponseInit) {
  const app = toAppError(error);
  const init: ResponseInit = typeof statusOrInit === "number" ? { status: statusOrInit } : statusOrInit ?? {};
  return NextResponse.json<ApiFailure>(
    { success: false, error: errorPayload(app) },
    { ...init, status: init.status ?? app.status }
  );
}

/**
 * Build a failure response from already-derived values.
 *
 * @internal Helpers that know a specific message (rather than a generic one)
 * use this to keep `fail` focused on error normalization.
 */
export function failure(code: string, message: string, status: number): NextResponse<ApiFailure> {
  return NextResponse.json<ApiFailure>({ success: false, error: { code, message } }, { status });
}

/**
 * Catch and normalize a thrown value for a route handler.
 *
 * Logs once with structured context, then returns the canonical failure
 * response. Never rethrows, so a handler cannot accidentally leak internals.
 */
export function handleRouteError(
  error: unknown,
  context: { route: string; requestId?: string } = { route: "unknown" },
  log?: (payload: Record<string, unknown>) => void
) {
  const app = toAppError(error);

  const payload: Record<string, unknown> = {
    route: context.route,
    requestId: context.requestId,
    error: {
      name: app.name,
      code: app.code,
      message: app.message,
      status: app.status,
      isInternal: app.isInternal,
    },
  };

  try {
    log?.({ ...payload, cause: app.cause instanceof Error ? app.cause.message : undefined });
  } catch {
    // Logging must never break the response.
  }

  return fail(app);
}
