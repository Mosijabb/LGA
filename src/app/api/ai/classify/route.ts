import { getWorkspaceContext } from "@/lib/workspace/context";
import { completeChatStructured } from "@/lib/openrouter/service";
import {
  getOpenRouterClient,
  resolveModel,
  resolveOpenRouterConfig,
} from "@/lib/openrouter";
import { fromCaughtError } from "@/lib/openrouter/errors";
import { fail, ok, handleRouteError } from "@/lib/api/response";
import { logger } from "@/lib/logger";
import { classifyPrompt, classifyResponseSchema, classifySchema } from "@/features/structured/classify";
import { getProductionRateLimiter } from "@/lib/ai/rate-limit/config";
import { appErrors } from "@/lib/errors/app-error";

/**
 * POST /api/ai/classify
 *
 * Demonstrates a *structured* (JSON-schema-constrained) AI call wired the way
 * the template intends: domain prompt/schema live in `src/features/**`, the
 * shared service in `src/lib/openrouter` owns model allowlisting, limits and
 * error normalization.
 *
 * Request body: `{ text: string }`
 * Response: `{ success: true, data: { topic, sentiment, summary } }`
 */
export const runtime = "nodejs";

const POLICY = { limit: 10, windowMs: 60_000 };

function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export async function POST(req: Request): Promise<Response> {
  const requestId = crypto.randomUUID();

  // Only signed-in workspaces (or the local shared workspace) may spend the AI key.
  try {
    await getWorkspaceContext(req);
  } catch (error) {
    return fail(error);
  }

  try {
    const body = (await req.json().catch(() => null)) as { text?: unknown } | null;
    if (!body || typeof body.text !== "string" || body.text.trim().length === 0) {
      return fail(
        appErrors.validation("`text` must be a non-empty string.", { fields: { text: ["Required"] } }),
        { headers: { "X-Request-Id": requestId } }
      );
    }

    const config = resolveOpenRouterConfig();
    if (!config.enabled) {
      return fail(
        appErrors.serviceDisabled("The AI service is not configured."),
        { headers: { "X-Request-Id": requestId } }
      );
    }

    const limiter = getProductionRateLimiter();
    const result = await limiter.hit({ type: "ip", value: clientIp(req) }, POLICY);
    if (!result.allowed) {
      return fail(
        appErrors.rateLimit("Too many requests. Please try again shortly."),
        { headers: { "X-Request-Id": requestId, "Retry-After": "60" } }
      );
    }

    const model = resolveModel(undefined, config);

    const completion = await completeChatStructured(
      getOpenRouterClient(),
      {
        model,
        messages: [{ role: "user", content: classifyPrompt(body.text) }],
        maxTokens: config.limits.maxTokens,
        responseSchema: classifyResponseSchema,
      },
      classifySchema,
      { limits: config.limits, requestId }
    );

    logger.info("classify.complete", { requestId, model, textLength: body.text.length });

    return ok(
      {
        topic: completion.text.topic,
        sentiment: completion.text.sentiment,
        summary: completion.text.summary,
      },
      { headers: { "X-Request-Id": requestId } }
    );
  } catch (error) {
    logger.error("classify.failed", {
      requestId,
      error: error instanceof Error ? error.message : String(error),
    });
    return handleRouteError(fromCaughtError(error), { route: "/api/ai/classify", requestId });
  }
}