import { resolveOpenRouterConfig } from "@/lib/openrouter/config";
import { resolveRateLimitConfig } from "@/lib/ai/rate-limit/config";
import { fail, ok } from "@/lib/api/response";
import { getWorkspaceContext } from "@/lib/workspace/context";

export const runtime = "nodejs";

/**
 * GET /api/ai/status
 *
 * Returns whether the AI service is configured, without exposing any secrets.
 * Signed-in workspaces only (it reveals the configured models).
 */
export async function GET(req: Request): Promise<Response> {
  try {
    await getWorkspaceContext(req);
  } catch (error) {
    return fail(error);
  }
  const config = resolveOpenRouterConfig();
  const rateLimit = resolveRateLimitConfig();

  return ok({
    configured: config.enabled,
    defaultModel: config.defaultModel,
    allowedModels: config.allowedModels,
    rateLimit: {
      enabled: rateLimit.enabled,
      persistent: rateLimit.persistent,
      store: rateLimit.store,
      limit: rateLimit.policy.limit,
      windowMs: rateLimit.policy.windowMs,
    },
  });
}
