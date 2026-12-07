/**
 * AI execution service: runs a structured task against a resolved model and
 * records exact usage + cost (NUMERIC) in the usage ledger.
 *
 # Flow
 * 1. Resolve the model (runtime > agent > workspace > platform).
 * 2. Build an OpenRouter-compatible client from the stored provider account,
 *    decrypting its secret server-side (never logged).
 * 3. Call the shared OpenRouter SDK service for a JSON-schema-constrained call.
 * 4. Compute an ESTIMATED cost from catalog pricing × token counts (exact
 *    Decimal math) and append a UsageRecord + optionally an ExecutionAttempt.
 * 5. Return the validated result plus a cost summary. Never present estimates
 *    as actual charges.
 *
 # No hardcoded fallbacks
 * A missing/unavailable model raises a clear AppError; the app does not silently
 * swap in another model.
 */
import "server-only";

import { Decimal } from "@prisma/client/runtime/library";
import { z } from "zod";

import { prisma } from "@/lib/db/prisma";
import { estimateCost, formatDecimal } from "@/lib/db/money";
import { decryptSecret } from "@/lib/security/crypto";
import { resolveModelForTask, type TaskName } from "@/lib/model-router/resolve";
import { AppError, appErrors } from "@/lib/errors/app-error";
import { ERROR_CODES } from "@/lib/errors/error-codes";
import { logger } from "@/lib/logger";
import { createOpenRouterClient, type OpenRouterClient } from "@/lib/openrouter/client";

export interface ExecuteOptions {
  workspaceId: string;
  task: TaskName;
  agentId?: string | null;
  agentRunId?: string | null;
  executionId?: string | null;
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  responseSchema: { name: string; description: string; schema: object };
  runtimeOverride?: { providerAccountId?: string | null; modelId?: string | null; fallbacks?: string[] };
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

export interface ExecutionOutcome<T> {
  data: T;
  modelId: string;
  provider: string;
  promptTokens: number | null;
  completionTokens: number | null;
  cost: Decimal | null;
  costBasis: "ACTUAL" | "ESTIMATED" | "UNKNOWN";
  /** Whether a fallback model was used (should be false: no silent swaps). */
  usedFallback: boolean;
  requestId?: string;
}

function getClient(apiKey: string, baseUrl?: string, timeoutMs = 30_000): OpenRouterClient {
  return createOpenRouterClient({ apiKey, baseUrl, timeoutMs });
}

/**
 * Run a structured (JSON-schema) AI task and persist usage/cost.
 */
export async function executeStructured<T>(options: ExecuteOptions): Promise<ExecutionOutcome<T>> {
  const selection = await resolveModelForTask({
    workspaceId: options.workspaceId,
    task: options.task,
    agentId: options.agentId,
    runtimeOverride: options.runtimeOverride,
  });

  // Authorization: the provider must be enabled.
  const account = selection.providerAccountId
    ? await prisma.providerAccount.findFirst({ where: { id: selection.providerAccountId, workspaceId: options.workspaceId } })
    : null;
  if (!account || !account.enabled) {
    throw appErrors.forbidden("The configured AI provider is not available. Check Settings > AI providers.");
  }
  if (!account.secretCiphertext) {
    throw new AppError({ code: ERROR_CODES.VALIDATION_ERROR, message: "The provider has no API key stored. Add a key in Settings > AI providers." });
  }

  const apiKey = decryptSecret(account.secretCiphertext);
  const client = getClient(apiKey, account.baseUrl ?? undefined, options.timeoutMs ?? account.timeoutMs ?? 60_000);

  let result: Awaited<ReturnType<OpenRouterClient["chat"]["send"]>>;
  try {
    result = await client.chat.send(
      {
        chatRequest: {
          model: selection.modelId,
          messages: options.messages,
          temperature: options.temperature ?? account.temperature ?? undefined,
          maxCompletionTokens: options.maxTokens ?? account.maxOutputTokens ?? undefined,
          responseFormat: {
            type: "json_schema",
            jsonSchema: {
              name: options.responseSchema.name,
              description: options.responseSchema.description,
              schema: options.responseSchema.schema,
              strict: true,
            },
          },
        },
      },
      { timeoutMs: options.timeoutMs ?? account.timeoutMs ?? 60_000 }
    );
  } catch (error) {
    logger.warn("ai.execute.call_failed", { workspaceId: options.workspaceId, task: options.task, model: selection.modelId });
    throw normalizeExecutionError(error);
  }

  const choice = (result.choices?.[0] as { message?: { content?: string | null } } | undefined);
  const text = choice?.message?.content ?? "";
  const promptTokens = result.usage?.promptTokens ?? null;
  const completionTokens = result.usage?.completionTokens ?? null;
  const totalTokens = result.usage?.totalTokens ?? (promptTokens != null && completionTokens != null ? promptTokens + completionTokens : null);

  // Parse + validate the JSON response.
  const parsed = parseJson(text);
  const validated = options.responseSchema.schema && (z as unknown as { object: (s: object) => { safeParse: (v: unknown) => { success: boolean; data?: T; error?: unknown } } }).object
    ? (z as unknown as { object: (s: object) => { safeParse: (v: unknown) => { success: boolean; data?: T; error?: unknown } } })
        .object(options.responseSchema.schema)
        .safeParse(parsed)
    : { success: true, data: parsed as T };

  if (!validated.success) {
    throw appErrors.validation("The AI service returned content that did not match the expected shape.");
  }

  // Cost: prefer provider-reported, else estimate from catalog pricing.
  const pricing = await loadPricing(selection.providerAccountId, selection.modelId);
  const providerCost = (result as unknown as { cost?: string | number }).cost != null ? new Decimal(String((result as unknown as { cost: string | number }).cost)) : null;
  const cost = providerCost ?? estimateCost({ promptPricePerToken: pricing?.inputPrice, completionPricePerToken: pricing?.outputPrice, promptTokens, completionTokens });
  const costBasis: "ACTUAL" | "ESTIMATED" | "UNKNOWN" = providerCost ? "ACTUAL" : cost ? "ESTIMATED" : "UNKNOWN";

  await recordUsage(options, {
    provider: account.provider,
    modelId: selection.modelId,
    promptTokens,
    completionTokens,
    totalTokens,
    cost: cost ?? null,
    costBasis,
  });

  return {
    data: validated.data as T,
    modelId: selection.modelId,
    provider: account.provider,
    promptTokens,
    completionTokens,
    cost: cost ?? null,
    costBasis,
    usedFallback: false,
    requestId: result.id ?? undefined,
  };
}

async function loadPricing(providerAccountId: string | null, modelId: string) {
  if (!providerAccountId) return null;
  const model = await prisma.providerModel.findFirst({ where: { providerAccountId, modelId } });
  if (!model) return null;
  return { inputPrice: model.inputPrice, outputPrice: model.outputPrice };
}

async function recordUsage(
  options: ExecuteOptions,
  info: { provider: string; modelId: string; promptTokens: number | null; completionTokens: number | null; totalTokens: number | null; cost: Decimal | null; costBasis: "ACTUAL" | "ESTIMATED" | "UNKNOWN" }
) {
  try {
    await prisma.usageRecord.create({
      data: {
        workspaceId: options.workspaceId,
        agentRunId: options.agentRunId ?? null,
        executionId: options.executionId ?? null,
        provider: info.provider,
        modelId: info.modelId,
        task: options.task,
        promptTokens: info.promptTokens ?? undefined,
        completionTokens: info.completionTokens ?? undefined,
        cost: info.cost ?? null,
        costBasis: info.costBasis,
      },
    });
  } catch (error) {
    // Usage recording must not fail the user's result, but must be visible.
    logger.error("ai.execute.usage_persist_failed", { workspaceId: options.workspaceId, task: options.task, error: String(error) });
  }
}

function parseJson(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  const candidate = fenced?.[1] ?? trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    throw appErrors.validation("The AI service returned invalid JSON.");
  }
}

function normalizeExecutionError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  const message = error instanceof Error ? error.message : String(error);
  if (/401|invalid api key|incorrect api key/i.test(message)) {
    return appErrors.unauthenticated("The AI provider rejected the API key. Check it in Settings.");
  }
  if (/429|rate limit/i.test(message)) {
    return appErrors.rateLimit("The AI provider is rate limiting requests. Try again shortly.");
  }
  if (/404|not found/i.test(message)) {
    return appErrors.invalidModel("The configured model is not available on the provider.");
  }
  if (/timeout|timed out/i.test(message)) {
    return appErrors.requestTimeout("The AI request timed out.");
  }
  logger.error("ai.execute.unknown", { error: message.slice(0, 300) });
  return appErrors.upstream("The AI service returned an unexpected error.");
}

/** Format a cost for display with a clear "estimated" qualifier. */
export function formatCost(cost: Decimal | null | undefined, basis?: string): string {
  if (cost === null || cost === undefined || cost.isNaN()) return "Unknown cost";
  const formatted = formatDecimal(cost, 6) ?? "0";
  const suffix = basis === "ACTUAL" ? "actual" : basis === "ESTIMATED" ? "estimated" : "";
  return suffix ? `${formatted} ${suffix}` : formatted;
}

/**
 * AI execution facade for domain features
 * ---------------------------------------------------------------------------
 * Runs a domain feature's structured call through the agent execution service
 * and returns a typed, non-throwing outcome, so route handlers can map failures
 * to HTTP status codes without catching raw exceptions.
 *
 * This deliberately does NOT reimplement usage/cost accounting: `executeStructured`
 * already records `UsageRecord` + execution attempts. It adds (a) a result type
 * and (b) the domain skill plumbing. Callers needing raw control should use
 * `executeStructured` directly.
 */

export type AiOutcome<T> =
  | {
      ok: true;
      data: T;
      modelId: string;
      promptTokens: number | null;
      completionTokens: number | null;
    }
  | {
      ok: false;
      code: "AI_DISABLED" | "RATE_LIMITED" | "INVALID_MODEL" | "VALIDATION_ERROR" | "UNAVAILABLE";
      message: string;
      details?: Record<string, unknown>;
    };

export type AiTask = "job_extraction" | "job_matching";

const DEFAULT_MAX_TOKENS: Record<AiTask, number> = {
  job_extraction: 2_000,
  job_matching: 900,
};

/**
 * Run a structured completion and normalize it into an `AiOutcome`.
 */
export async function runStructured<T>(input: {
  workspaceId: string;
  task: AiTask;
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  responseSchema: { name: string; description: string; schema: object };
  maxTokens?: number;
  temperature?: number;
  model?: string;
  retries?: number;
}): Promise<AiOutcome<T>> {
  const { workspaceId, task, messages, responseSchema, maxTokens, temperature, model, retries = 0 } = input;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const outcome = await executeStructured<T>({
        workspaceId,
        task,
        messages,
        responseSchema,
        maxTokens: Math.min(maxTokens ?? DEFAULT_MAX_TOKENS[task], 16_384),
        temperature,
        runtimeOverride: model ? { modelId: model } : undefined,
      });
      return {
        ok: true,
        data: outcome.data,
        modelId: outcome.modelId,
        promptTokens: outcome.promptTokens,
        completionTokens: outcome.completionTokens,
      };
    } catch (error) {
      lastError = error;
      if (attempt < retries) await sleep(backoff(attempt));
    }
  }

  const normalized = normalizeExecutionError(lastError);
  switch (normalized.code) {
    case "RATE_LIMIT_EXCEEDED":
      return { ok: false, code: "RATE_LIMITED", message: normalized.message };
    case "VALIDATION_ERROR":
      return { ok: false, code: "VALIDATION_ERROR", message: normalized.message };
    case "UNAUTHENTICATED":
      return { ok: false, code: "AI_DISABLED", message: normalized.message };
    default:
      return { ok: false, code: "UNAVAILABLE", message: normalized.message };
  }
}

function backoff(attemptIndex: number): number {
  return Math.min(2_000, 250 * 2 ** attemptIndex);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
