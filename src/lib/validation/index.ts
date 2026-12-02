import { z } from "zod";

import { appErrors } from "@/lib/errors/app-error";
import type { AppError } from "@/lib/errors/app-error";

/**
 * Small Zod helpers shared by route handlers and form schemas.
 *
 * These exist so the same validation rules power client-side forms and
 * server-side route handlers from one definition.
 */

/** An error carrying Zod's flattened field map, for the validation error code. */
export interface ValidationDetails {
  fields?: Record<string, string[]>;
  formErrors?: string[];
}

/**
 * Parse a value with a Zod schema, converting failure into an `AppError`.
 *
 * @example
 * ```ts
 * const body = parseJsonBody(req, chatSchema); // throws AppError on failure
 * ```
 */
export function parseWithSchema<T extends z.ZodTypeAny>(
  schema: T,
  input: unknown,
  options?: { formErrors?: boolean }
): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const details = options?.formErrors
      ? z.flattenError(result.error)
      : z.flattenError(result.error);
    throw appErrors.validation("Please check your input and try again.", details);
  }
  return result.data;
}

/** Variant that returns the error instead of throwing (for `if` guards). */
export function tryParseWithSchema<T extends z.ZodTypeAny>(
  schema: T,
  input: unknown
): { data: z.infer<T> | null; error: AppError | null } {
  const result = schema.safeParse(input);
  if (!result.success) {
    return { data: null, error: appErrors.validation("Please check your input and try again.", z.flattenError(result.error)) };
  }
  return { data: result.data, error: null };
}

/**
 * Coerce an arbitrary unknown into `Record<string, unknown>`, throwing a
 * validation error when it isn't a non-null object. Used to guard route bodies.
 */
export function requireRecord(input: unknown, field = "body"): Record<string, unknown> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw appErrors.validation(`${field} must be a JSON object.`);
  }
  return input as Record<string, unknown>;
}

/**
 * Extract an optional string with a length bound from an unknown body.
 * Returns `undefined` when absent, throws a validation error when present but
 * wrong type or too long.
 */
export function optionalString(
  input: unknown,
  field: string,
  maxLength = 4_000
): string | undefined {
  if (input === undefined || input === null) {
    return undefined;
  }
  if (typeof input !== "string") {
    throw appErrors.validation(`${field} must be a string.`, { fields: { [field]: ["Expected a string"] } });
  }
  if (input.length > maxLength) {
    throw appErrors.validation(`${field} must be at most ${maxLength} characters.`, {
      fields: { [field]: [`Must be at most ${maxLength} characters`] },
    });
  }
  return input;
}

export { z };
