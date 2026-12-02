import type { FieldError, FieldErrors, FieldPath, FieldValues } from "react-hook-form";

/**
 * Resolve the message to show for a field.
 *
 * An explicit `error` prop wins; otherwise the message produced by RHF/Zod
 * validation is used. Without this fallback, client-side validation failures
 * surfaced only through `aria-invalid` and were never rendered to the user.
 */
export function resolveFieldError(
  explicit: string | undefined,
  rhfError: { message?: string } | undefined
): string | undefined {
  return explicit ?? rhfError?.message;
}

/** The DOM ids used to wire an input to its description and error messages. */
export function fieldErrorIds(name: string): { descriptionId: string; errorId: string } {
  return { descriptionId: `${name}-description`, errorId: `${name}-error` };
}

export type { FieldError, FieldErrors };
export type { FieldPath, FieldValues };