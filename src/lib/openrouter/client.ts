import "server-only";

import { OpenRouter } from "@openrouter/sdk";

import { resolveOpenRouterConfig } from "@/lib/openrouter/config";
import { AppError } from "@/lib/errors/app-error";
import { ERROR_CODES } from "@/lib/errors/error-codes";

/**
 * The server-side OpenRouter client.
 *
 * # Hard rules for this module
 *
 * - **Never** imported by a `"use client"` module or anything reachable from
 *   the browser bundle. The API key lives here and must not cross that line.
 * - **One instance per process**, created lazily on first use and cached.
 * - Domain-specific prompts belong in `src/features/**`, not here.
 *
 * The instance is created lazily so that a misconfigured server still boots
 * for non-AI routes; instead it fails only when an AI call is attempted.
 */

let cachedClient: OpenRouter | undefined;

/**
 * Return the process-wide OpenRouter client.
 *
 * @throws {AppError} when the API key is missing or the request would not work.
 */
export function getOpenRouterClient(): OpenRouter {
  if (cachedClient) {
    return cachedClient;
  }

  const config = resolveOpenRouterConfig();

  if (!config.apiKey) {
    throw new AppError({
      code: ERROR_CODES.UNAUTHENTICATED,
      message: "The AI service is not configured.",
    });
  }

  // Server-only by construction: this module is never reachable from the
  // client bundle, so the key cannot leak into a browser request.
  cachedClient = new OpenRouter({
    apiKey: config.apiKey,
    httpReferer: config.siteUrl || undefined,
    appTitle: config.appName || undefined,
    timeoutMs: config.limits.timeoutMs,
  });

  return cachedClient;
}

/**
 * Test seam: replace the cached client.
 *
 * Tests must restore the previous client in `afterEach`; a leaked mock would
 * silently make subsequent tests exercise the fake instead of the SDK.
 */
export function __setOpenRouterClientForTesting(
  client: OpenRouter | undefined
): void {
  cachedClient = client;
}

/**
 * Drop the cached client.
 *
 * Useful when a process-level config reload happens (tests, Vercel build
 * steps that mutate env between calls).
 */
export function resetOpenRouterClient(): void {
  cachedClient = undefined;
}
