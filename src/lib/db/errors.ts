// ---------------------------------------------------------------------------
// Database error handling
// ---------------------------------------------------------------------------
// Repositories translate low-level Prisma/driver errors into explicit results or
// AppError instances. Raw Prisma errors and connection strings must never reach
// a client response; log them server-side only.
import "server-only";

import { Prisma } from "@prisma/client";

import { AppError, appErrors } from "@/lib/errors/app-error";
import { logger, redact } from "@/lib/logger";

export type DbResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: AppError };

/** Success result helper. */
export function ok<T>(data: T): DbResult<T> {
  return { ok: true, data };
}

/** Failure result helper. */
export function fail(error: AppError): DbResult<never> {
  return { ok: false, error };
}

/**
 * Normalize a thrown value (typically a Prisma error) into an `AppError`.
 *
 * Known Prisma codes map to stable messages. Unknown errors become
 * INTERNAL_ERROR with a generic message; the original is logged (redacted) but
 * never included in the returned error's message.
 */
export function toDbError(error: unknown, context: Record<string, unknown> = {}): AppError {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    // Prisma error codes: https://www.prisma.io/docs/orm/reference/error-reference
    switch (error.code) {
      case "P2002":
        return appErrors.validation("A record with that value already exists.", {
          ...context,
          prismaCode: error.code,
        });
      case "P2025":
        return appErrors.notFound("The requested record was not found.");
      case "P2003":
        return appErrors.validation("A related record does not exist.", { ...context, prismaCode: error.code });
      case "P2024":
        // Timed out acquiring a connection from the pool.
        return appErrors.serviceDisabled("The database is busy. Please try again.");
      default:
        logger.error("db.prisma.known_error", {
          ...context,
          prismaCode: error.code,
          meta: (error as Prisma.PrismaClientKnownRequestError).meta,
        });
        return appErrors.internal(error);
    }
  }

  if (error instanceof Prisma.PrismaClientInitializationError) {
    logger.error("db.init_error", { ...context, message: error.message });
    return appErrors.serviceDisabled("The database is unavailable.");
  }

  if (error instanceof Prisma.PrismaClientValidationError) {
    logger.error("db.validation_error", { ...context, message: error.message });
    return appErrors.internal(error);
  }

  logger.error("db.unexpected_error", { ...context, error: redact({ error: String(error) }) });
  return appErrors.internal(error);
}

/** True when the error is a known database connectivity/timeout failure. */
export function isDbUnavailable(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientInitializationError ||
    (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2024") ||
    (error instanceof Error && /connection.*refused|ECONNREFUSED|ETIMEDOUT/i.test(error.message))
  );
}