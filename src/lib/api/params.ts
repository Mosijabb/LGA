// ---------------------------------------------------------------------------
// Zod validation for route path params and query strings
// ---------------------------------------------------------------------------
// Every `[id]` segment and every query parameter is parsed through a schema
// before it reaches Prisma. Failures throw a VALIDATION_ERROR AppError, which
// `route()` turns into a 400 with a safe message.
import { z } from "zod";

import { appErrors } from "@/lib/errors/app-error";

/** Record ids are cuids (letters/digits); allow `-`/`_` for uuid-style ids. */
export const idParam = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/, "Invalid id.");

/** `{ id }` path params. */
export const idParams = z.object({ id: idParam });

/** Parse awaited route params; throws a 400-mapped AppError on failure. */
export async function parseParams<S extends z.ZodTypeAny>(
  params: Promise<Record<string, string>> | undefined,
  schema: S,
  message = "Invalid path parameter."
): Promise<z.infer<S>> {
  const parsed = schema.safeParse((await params) ?? {});
  if (!parsed.success) throw appErrors.validation(message);
  return parsed.data;
}

/** Shortcut for the common `[id]` segment. */
export async function parseIdParam(
  params: Promise<Record<string, string>> | undefined,
  message = "A valid id is required."
): Promise<string> {
  return (await parseParams(params, idParams, message)).id;
}

/**
 * Parse a request's query string. Empty values are treated as absent so
 * `?status=` behaves like no filter. Repeated keys keep the last value.
 */
export function parseQuery<S extends z.ZodTypeAny>(
  request: Request,
  schema: S,
  message = "Invalid query parameters."
): z.infer<S> {
  const entries: Record<string, string> = {};
  for (const [key, value] of new URL(request.url).searchParams) {
    if (value !== "") entries[key] = value;
  }
  const parsed = schema.safeParse(entries);
  if (!parsed.success) throw appErrors.validation(message);
  return parsed.data;
}

/** `YYYY-MM-DD` calendar date. */
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => !Number.isNaN(new Date(`${v}T00:00:00Z`).getTime()), "Invalid date.");

/** Comma-separated list of tokens (the data tables send arrays as "a,b"). */
export function csvList<T extends z.ZodType<unknown, string>>(item: T, max = 20) {
  return z
    .string()
    .max(2000)
    .transform((v) =>
      v
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    )
    .pipe(z.array(item).max(max));
}
