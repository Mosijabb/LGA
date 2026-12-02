// ---------------------------------------------------------------------------
// Environment validation (server-side only)
// ---------------------------------------------------------------------------
// Server-only guardrail.
//
// This module is imported exclusively from server-side code (Route Handlers,
// Server Actions and `src/lib/openrouter/*`). The `server-only` package makes a
// client import a *build error*, closing the gap the old grep-based check left
// open: a `"use client"` module that transitively imports this file fails the
// build instead of silently shipping server code to the browser.
import "server-only";

import { z } from "zod";

/**
 * Server-side environment variables for the OpenRouter integration.
 *
 * Deliberately uses a non-`NEXT_PUBLIC_` key: the API key must never reach the
 * browser bundle. See docs: ARCHITECTURE.md §7.
 */
const openRouterEnvSchema = z.object({
  OPENROUTER_API_KEY: z.string().optional(),
  OPENROUTER_DEFAULT_MODEL: z.string().min(1, "OPENROUTER_DEFAULT_MODEL must not be empty."),
  OPENROUTER_ALLOWED_MODELS: z.string().min(1, "OPENROUTER_ALLOWED_MODELS must not be empty."),
  OPENROUTER_SITE_URL: z.string().url("OPENROUTER_SITE_URL must be a valid URL.").optional(),
  OPENROUTER_APP_NAME: z.string().min(1, "OPENROUTER_APP_NAME must not be empty.").optional(),
  AI_API_ENABLED: z
    .enum(["true", "false", "1", "0"])
    .default("false")
    .transform((value) => value === "true" || value === "1"),
  AI_DEMO_ENABLED: z
    .enum(["true", "false", "1", "0"])
    .default("false")
    .transform((value) => value === "true" || value === "1"),
  MAX_CHAT_MESSAGE_LENGTH: z.coerce.number().int().positive().default(4000),
  MAX_CHAT_TOKENS: z.coerce.number().int().positive().default(1024),
  OPENROUTER_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  RATE_LIMIT_PREFIX: z.string().default("ai"),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
});

export type OpenRouterEnv = z.infer<typeof openRouterEnvSchema>;

const parseEnv = (input: NodeJS.ProcessEnv): OpenRouterEnv => {
  const result = openRouterEnvSchema.safeParse({
    OPENROUTER_API_KEY: input.OPENROUTER_API_KEY?.trim(),
    OPENROUTER_DEFAULT_MODEL: input.OPENROUTER_DEFAULT_MODEL?.trim(),
    OPENROUTER_ALLOWED_MODELS: input.OPENROUTER_ALLOWED_MODELS?.trim(),
    OPENROUTER_SITE_URL: input.OPENROUTER_SITE_URL?.trim(),
    OPENROUTER_APP_NAME: input.OPENROUTER_APP_NAME?.trim(),
    AI_API_ENABLED: input.AI_API_ENABLED,
    AI_DEMO_ENABLED: input.AI_DEMO_ENABLED,
    MAX_CHAT_MESSAGE_LENGTH: input.MAX_CHAT_MESSAGE_LENGTH,
    MAX_CHAT_TOKENS: input.MAX_CHAT_TOKENS,
    OPENROUTER_TIMEOUT_MS: input.OPENROUTER_TIMEOUT_MS,
    RATE_LIMIT_PREFIX: input.RATE_LIMIT_PREFIX,
    RATE_LIMIT_MAX: input.RATE_LIMIT_MAX,
    RATE_LIMIT_WINDOW_MS: input.RATE_LIMIT_WINDOW_MS,
  });

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(
      `Invalid environment configuration:\n${details}\n\nSee .env.example for the full list.`
    );
  }

  return result.data;
};

/**
 * The single source of truth for server-side configuration.
 *
 * Values are validated on first use and cached for the lifetime of the process.
 * Importing this module in a client component is a build error because of the
 * `server-only` import above.
 */
let cachedEnv: OpenRouterEnv | undefined;

export function getEnv(): OpenRouterEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  cachedEnv = parseEnv(process.env);
  return cachedEnv;
}

/**
 * True when every server-side variable required by an AI request is present.
 *
 * Deliberately ignores `OPENROUTER_API_KEY` presence logic here — that is
 * checked at request time so the rest of the app can start without AI config.
 */
export function isAiConfigured(): boolean {
  const env = getEnv();
  return env.AI_API_ENABLED && env.OPENROUTER_DEFAULT_MODEL.length > 0;
}

/**
 * Validates that the configured default model is present in the allowlist.
 *
 * Called lazily by the shared OpenRouter service and by the AI configuration
 * endpoint. Kept out of module scope so a missing default is a runtime,
 * descriptive error rather than a silent empty request.
 */
export function validateModelAllowlist(defaultModel: string, allowedModels: readonly string[]): void {
  if (allowedModels.length === 0) {
    throw new Error("OPENROUTER_ALLOWED_MODELS must contain at least one model.");
  }

  if (!allowedModels.includes(defaultModel)) {
    throw new Error(
      `OPENROUTER_DEFAULT_MODEL "${defaultModel}" is not listed in OPENROUTER_ALLOWED_MODELS.`
    );
  }
}