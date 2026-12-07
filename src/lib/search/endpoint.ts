// ---------------------------------------------------------------------------
// Save-time validation of user-supplied job-source endpoints (SSRF)
// ---------------------------------------------------------------------------
// Fetch time is the real defence (`safeFetch` re-validates and pins on every
// hop); this rejects obviously unsafe URLs early so they are never stored and
// the user gets a clear message.
import "server-only";

import { appErrors, type AppError } from "@/lib/errors/app-error";
import { SafeFetchError, assertPublicUrl, validateOutboundUrl, type Resolver } from "@/lib/net/safe-fetch";

/** Providers whose `endpoint` is fetched as-is (the host is user-controlled). */
const FETCHED_ENDPOINT_PROVIDERS = new Set(["rss", "teamtailor"]);

/**
 * Returns null when the endpoint may be saved/tested, or a validation AppError.
 * Every endpoint must be a plain http(s) URL without credentials or a private
 * IP literal; for providers that fetch the endpoint, the host must also
 * resolve to public addresses only.
 */
export async function checkSourceEndpoint(
  providerType: string,
  endpoint: string | null | undefined,
  options: { resolver?: Resolver } = {}
): Promise<AppError | null> {
  if (!endpoint) return null;
  try {
    if (FETCHED_ENDPOINT_PROVIDERS.has(providerType)) {
      await assertPublicUrl(endpoint, options);
    } else {
      validateOutboundUrl(endpoint);
    }
    return null;
  } catch (error) {
    if (error instanceof SafeFetchError) {
      return appErrors.validation(`Feed URL not allowed: ${error.message}`, { reason: error.reason });
    }
    throw error;
  }
}
