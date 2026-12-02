import { z } from "zod";

import { fail, handleRouteError, ok } from "@/lib/api/response";
import { appErrors } from "@/lib/errors/app-error";
import { parseWithSchema } from "@/lib/validation";

/**
 * A deliberately trivial example route demonstrating the infrastructure that
 * every AI route will sit on top of.
 *
 * Request body: `{ name: string }` — the server validates even though a client
 * would normally run the same rule. Nothing here talks to a provider.
 */
const exampleSchema = z.object({
  name: z.string().min(1).max(64).trim(),
});

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const raw = await req.json().catch(() => null);
    if (raw === null) {
      return fail(appErrors.validation("Request body must be valid JSON."));
    }

    const { name } = parseWithSchema(exampleSchema, raw);
    return ok({ echoed: name, length: name.length });
  } catch (error) {
    return handleRouteError(error, { route: "/api/example" });
  }
}
