/**
 * Zod-backed validation helpers for route handlers and server actions.
 *
 * Centralizes the pattern of parsing untrusted input against a Zod schema and
 * converting failures into structured `AppError` instances. Never leaks schema
 * issue details to clients beyond a field hint.
 */

import { z } from "zod";

import { appErrors } from "@/lib/errors/app-error";

/**
 * Parse `input` against `schema`. Returns the validated data on success.
 *
 * @throws {AppError} with code `VALIDATION_ERROR` when parsing fails.
 */
export function parseWithSchema<T extends z.ZodTypeAny>(
  schema: T,
  input: unknown
): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw appErrors.validation(
      issue?.message ?? "Please check your input and try again.",
      issue && issue.path && issue.path.length > 0
        ? { field: String(issue.path[0]) }
        : undefined
    );
  }
  return result.data;
}