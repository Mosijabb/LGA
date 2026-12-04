import "server-only";

import { z } from "zod";

import { AppError } from "@/lib/errors/app-error";
import { ERROR_CODES } from "@/lib/errors/error-codes";
import {
  DEFAULT_MODEL_FALLBACK,
  resolveAllowedModels,
} from "@/lib/openrouter/models";
import type { OpenRouterModelId } from "@/lib/openrouter/models";

/**
 * Shape of the SDK request the service sends for a non-streaming completion.
 *
 * Domain concerns (prompt text, system instructions, response shaping) belong
 * to `src/features/**`, never here. This type describes only what the shared
 * provider needs: a model, messages, and optional generation limits.
 */
export interface OpenRouterChatRequestInput {
  /** Model to use. Validated against the allowlist before use. */
  model: string;
  /** Conversation messages, in order. */
  messages: OpenRouterMessage[];
  /** Maximum output tokens. Capped server-side. */
  maxTokens?: number;
  /** Sampling temperature (0–2). */
  temperature?: number;
  /**
   * Optional JSON Schema the response must conform to (structured outputs).
   *
   * The schema is passed to the provider as a JSON-Schema response format and
   * the raw output is validated against a Zod schema by `completeChatStructured`
   * before it is returned to a caller.
   */
  responseSchema?: {
    /** Stable name (a-z A-Z 0-9 _ -, max 64 chars) used by the provider. */
    name: string;
    /** Human-readable description of the shape. */
    description?: string;
    /** The JSON Schema (object shape) the response must conform to. */
    schema: Record<string, unknown>;
  };
}

export interface OpenRouterMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/** Runtime limits applied on top of whatever the request asks for. */
export interface GenerationLimits {
  /** Hard cap on output tokens. */
  maxTokens: number;
  /** Maximum characters in a single message. */
  maxMessageLength: number;
  /** Overall request timeout in milliseconds. */
  timeoutMs: number;
}

const chatRequestSchema = z.object({
  model: z.string().min(1).max(200),
  messages: z
    .array(
      z.object({
        role: z.enum(["system", "user", "assistant"]),
        content: z.string().min(0).max(100_000),
      })
    )
    .min(1)
    .max(200),
  maxTokens: z.number().int().positive().max(16_384).optional(),
  temperature: z.number().min(0).max(2).optional(),
  responseSchema: z
    .object({
      name: z.string().min(1).max(64).regex(/^[a-zA-Z0-9_-]+$/),
      description: z.string().max(1_000).optional(),
      schema: z.record(z.string(), z.unknown()),
    })
    .optional(),
});

export type OpenRouterChatRequest = z.infer<typeof chatRequestSchema>;

/**
 * Normalize + validate everything the shared service needs.
 *
 * Returns a frozen config that the service treats as authoritative: limits are
 * capped here, the model is resolved from the allowlist, and missing values
 * fall back to the defaults. Throws a structured `AppError` on misconfiguration
 * so the failure is descriptive and logged, never a raw SDK error.
 */
export function resolveOpenRouterConfig(
  env: NodeJS.ProcessEnv = process.env
): {
  apiKey: string;
  defaultModel: string;
  allowedModels: string[];
  limits: GenerationLimits;
  siteUrl?: string;
  appName?: string;
  enabled: boolean;
} {
  const rawApiKey = env.OPENROUTER_API_KEY?.trim();
  const rawDefaultModel = env.OPENROUTER_DEFAULT_MODEL?.trim();
  const rawAllowed = env.OPENROUTER_ALLOWED_MODELS?.trim();
  const rawSiteUrl = env.OPENROUTER_SITE_URL?.trim();
  const rawAppName = env.OPENROUTER_APP_NAME?.trim();

  const apiKey = rawApiKey ?? "";
  const defaultModel = rawDefaultModel ?? DEFAULT_MODEL_FALLBACK[0]!;
  const allowedModels = resolveAllowedModels(rawAllowed);

  const maxTokens = clampInt(env.MAX_CHAT_TOKENS, 1024, 1, 16_384);
  const maxMessageLength = clampInt(env.MAX_CHAT_MESSAGE_LENGTH, 4000, 1, 100_000);
  const timeoutMs = clampInt(env.OPENROUTER_TIMEOUT_MS, 30_000, 1_000, 120_000);

  // The allowlist must include the default; otherwise every request fails.
  if (!allowedModels.includes(defaultModel)) {
    throw new AppError({
      code: ERROR_CODES.VALIDATION_ERROR,
      message: `OPENROUTER_DEFAULT_MODEL is not listed in OPENROUTER_ALLOWED_MODELS.`,
      details: { defaultModel, allowedModels },
    });
  }

  return Object.freeze({
    apiKey,
    defaultModel,
    allowedModels,
    limits: Object.freeze({ maxTokens, maxMessageLength, timeoutMs }),
    siteUrl: rawSiteUrl,
    appName: rawAppName,
    enabled: apiKey.length > 0,
  });
}

/**
 * Parse an integer with a fallback default and hard bounds.
 *
 * Returns `fallback` (not `min`) when the value is absent, empty, or unparseable,
 * so a typo like `OPENROUTER_TIMEOUT_MS="3O000"` cannot silently become 1000ms.
 */
function clampInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return fallback;
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed) || String(parsed) !== trimmed.split(".")[0]) {
    return fallback;
  }
  return Math.min(Math.max(parsed, min), max);
}

/**
 * Resolve a model request against the allowlist, with a helpful error.
 *
 * Called on every request — this is the boundary that stops the browser from
 * steering the gateway at an unapproved model.
 */
export function resolveModel(
  requested: string | undefined,
  config: ReturnType<typeof resolveOpenRouterConfig>
): string {
  const candidate = requested?.trim() || config.defaultModel;

  if (!config.allowedModels.includes(candidate)) {
    throw new AppError({
      code: ERROR_CODES.INVALID_MODEL,
      message: "That model is not available.",
      details: { requested: candidate, allowedModels: config.allowedModels },
    });
  }

  // Keep the typed brand for call sites that want it.
  return candidate as OpenRouterModelId;
}

/**
 * Validate a plain object into a chat request.
 *
 * The same schema that types the internal request also gates it at runtime, so
 * a malformed or over-long message from any caller (including the demo
 * playground) is rejected before it reaches the SDK.
 */
export function parseChatRequest(
  input: unknown
): OpenRouterChatRequest {
  const result = chatRequestSchema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new AppError({
      code: ERROR_CODES.VALIDATION_ERROR,
      message: issue?.message ?? "Invalid request.",
      details:
        issue && issue.path && issue.path.length > 0
          ? { field: String(issue.path[0]) }
          : undefined,
    });
  }
  return result.data;
}
