import { resolveOpenRouterConfig } from "@/lib/openrouter/config";
import { resolveRateLimitConfig } from "@/lib/ai/rate-limit/config";
import { ok } from "@/lib/api/response";

export const runtime = "nodejs";

/**
 * GET /api/ai/status
 *
 * Returns whether the AI service is configured, without exposing any secrets.
 * Used by the AI Playground to show a setup message when credentials are missing.
 */
export async function GET(): Promise<Response> {
  const config = resolveOpenRouterConfig();
  const rateLimit = resolveRateLimitConfig();

  return ok({
    configured: config.enabled,
    defaultModel: config.defaultModel,
    allowedModels: config.allowedModels,
    rateLimit: {
      enabled: rateLimit.enabled,
      persistent: rateLimit.persistent,
      limit: rateLimit.policy.limit,
      windowMs: rateLimit.policy.windowMs,
    },
  });
}
