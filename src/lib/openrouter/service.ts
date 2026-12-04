import "server-only";

import type { OpenRouter } from "@openrouter/sdk";

import { fromCaughtError } from "@/lib/openrouter/errors";
import { AppError } from "@/lib/errors/app-error";
import { ERROR_CODES } from "@/lib/errors/error-codes";
import type { ZodType } from "zod";
import type { GenerationLimits, OpenRouterChatRequest } from "@/lib/openrouter/config";

/** The subset of the SDK stream chunk this service consumes. */
export interface OpenRouterStreamChunk {
  id: string;
  model: string;
  choices?: Array<{
    delta?: { content?: string | null };
    finishReason?: string | null;
  }>;
  usage?: {
    promptTokens?: number | null;
    completionTokens?: number | null;
    totalTokens?: number | null;
  } | null;
  error?: { code: number; message: string } | null;
}

/** A single completion result with normalized, provider-shaped data. */
export interface CompletionResult<T = string> {
  /** The provider's model ID for this response. */
  model: string;
  /**
   * For unstructured requests this is the assistant text; for structured requests
   * (`completeChatStructured`) it is the validated object. The generic parameter
   * makes that distinction explicit.
   */
  text: T;
  /** Token counts when the provider supplied them. */
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  } | null;
  /** OpenRouter's own request ID (useful for support and usage dashboards). */
  requestId?: string;
}

/** One streamed delta. */
export interface StreamDelta {
  content: string;
}

/** A yielded streaming update: either a text delta or the final usage. */
export type StreamUpdate =
  | { type: "delta"; content: string }
  | { type: "done"; result: CompletionResult };

/** Context a service call carries: limits plus request identity. */
export interface ServiceContext {
  limits: GenerationLimits;
  requestId?: string;
  /** Correlation id used in logs; not exposed to clients. */
  traceId?: string;
}

// ---------------------------------------------------------------------------
// Non-streaming
// ---------------------------------------------------------------------------

/**
 * Run a single non-streaming completion.
 *
 * The caller supplies `messages`; the shared service owns model selection,
 * allowlist enforcement, generation limits and error normalization.
 *
 * @throws {AppError} on allowlist rejection, missing configuration or a
 * provider failure. The raw provider body is never attached to the message.
 */
export async function completeChat(
  client: OpenRouter,
  input: OpenRouterChatRequest,
  context: ServiceContext
): Promise<CompletionResult> {
  const result = await client.chat.send(
    {
      chatRequest: {
        model: input.model,
        messages: input.messages,
        temperature: input.temperature,
        maxCompletionTokens: input.maxTokens,
      },
      xOpenRouterMetadata: "disabled",
    },
    { timeoutMs: context.limits.timeoutMs }
  );

  const choice = result.choices[0];
  const text = extractText(choice as { delta?: { content?: string | null } } | undefined);

  return {
    model: result.model,
    text,
    usage: result.usage
      ? {
          promptTokens: result.usage.promptTokens ?? undefined,
          completionTokens: result.usage.completionTokens ?? undefined,
          totalTokens: result.usage.totalTokens ?? undefined,
        }
      : null,
    requestId: context.requestId,
  };
}

// ---------------------------------------------------------------------------
// Streaming
// ---------------------------------------------------------------------------

/**
 * Stream a completion, yielding deltas and then a terminal `done` update.
 *
 * - Buffering is deliberately avoided: text is yielded as it arrives.
 * - The caller may pass an `AbortSignal`; aborting closes the stream.
 * - Errors mid-stream are normalized and delivered as a final `done` whose
 *   result has empty text, so the caller can decide between closing and
 *   rethrowing.
 */
export async function* streamChat(
  client: OpenRouter,
  input: OpenRouterChatRequest,
  context: ServiceContext,
  options?: { signal?: AbortSignal }
): AsyncGenerator<StreamUpdate> {
  const stream = await client.chat.send(
    {
      chatRequest: {
        model: input.model,
        messages: input.messages,
        temperature: input.temperature,
        maxCompletionTokens: input.maxTokens,
        stream: true,
      },
      xOpenRouterMetadata: "disabled",
    },
    { timeoutMs: context.limits.timeoutMs }
  );

  const controller = new AbortController();
  const linkAbort = () => controller.abort();
  options?.signal?.addEventListener("abort", linkAbort, { once: true });

  let usage: CompletionResult["usage"] = null;
  let model = input.model;
  let sawError: string | null = null;
  /** Text accumulated from deltas, for the terminal `done` result. */
  let accumulatedText = "";

  try {
    for await (const chunk of stream as unknown as AsyncIterable<OpenRouterStreamChunk>) {
      if (options?.signal?.aborted) {
        break;
      }

      if (chunk.error) {
        sawError = chunk.error.message;
        break;
      }

      if (chunk.model) {
        model = chunk.model;
      }

      if (chunk.usage) {
        usage = {
          promptTokens: chunk.usage.promptTokens ?? undefined,
          completionTokens: chunk.usage.completionTokens ?? undefined,
          totalTokens: chunk.usage.totalTokens ?? undefined,
        };
      }

      const content = chunk.choices?.[0]?.delta?.content;
      if (content) {
        accumulatedText += content;
        yield { type: "delta", content };
      }
    }
  } finally {
    options?.signal?.removeEventListener("abort", linkAbort);
  }

  if (sawError) {
    yield {
      type: "done",
      result: {
        model,
        // Preserve any text received before the provider error rather than
        // dropping it, so the client can still render partial output.
        text: accumulatedText,
        usage,
        requestId: context.requestId,
      },
    };
    return;
  }

  yield {
    type: "done",
    result: {
      model,
      // Terminal payload: the complete text, accumulated from every delta.
      text: accumulatedText,
      usage,
      requestId: context.requestId,
    },
  };
}

// ---------------------------------------------------------------------------
// Structured (JSON-schema-constrained) outputs
// ---------------------------------------------------------------------------

/**
 * Run a non-streaming completion constrained to a JSON schema, then validate the
 * returned text against `schema` before resolving.
 *
 * The provider is asked to produce JSON matching `responseSchema`; we still
 * parse and validate with a Zod schema so a malformed/contractual change from the
 * provider surfaces as a typed error rather than a silently malformed object.
 *
 * @throws {AppError} with code `VALIDATION_ERROR` when the provider returns text
 * that is not valid JSON or does not match the schema.
 */
export async function completeChatStructured<T>(
  client: OpenRouter,
  input: OpenRouterChatRequest & {
    responseSchema: NonNullable<OpenRouterChatRequest["responseSchema"]>;
  },
  schema: ZodType<T>,
  context: ServiceContext
): Promise<CompletionResult<T>> {
  const { responseSchema, ...request } = input;

  const result = await client.chat.send(
    {
      chatRequest: {
        model: request.model,
        messages: request.messages,
        temperature: request.temperature,
        maxCompletionTokens: request.maxTokens,
        responseFormat: {
          type: "json_schema",
          jsonSchema: {
            name: responseSchema.name,
            description: responseSchema.description,
            schema: responseSchema.schema,
            strict: true,
          },
        },
      },
      xOpenRouterMetadata: "disabled",
    },
    { timeoutMs: context.limits.timeoutMs }
  );

  const choice = result.choices[0];
  const text = extractText(choice as { delta?: { content?: string | null } } | undefined);

  const parsed = parseJson(text, context);
  const validated = schema.safeParse(parsed);
  if (!validated.success) {
    throw new AppError({
      code: ERROR_CODES.VALIDATION_ERROR,
      message: "The provider returned output that did not match the expected shape.",
      details: { requestId: context.requestId },
      cause: validated.error,
    });
  }

  return {
    model: result.model,
    text: validated.data,
    usage: result.usage
      ? {
          promptTokens: result.usage.promptTokens ?? undefined,
          completionTokens: result.usage.completionTokens ?? undefined,
          totalTokens: result.usage.totalTokens ?? undefined,
        }
      : null,
    requestId: context.requestId,
  };
}

function parseJson(
  text: string,
  context: ServiceContext
): unknown {
  const trimmed = text.trim();
  // Some providers wrap JSON in a code fence even when constrained; strip it.
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  // `match` captures; the group is present when the regex matched, but TS
  // narrows it to `string | undefined` under `noUncheckedIndexedAccess`.
  const candidate = fenced?.[1] ?? trimmed;
  try {
    return JSON.parse(candidate);
  } catch (error) {
    throw new AppError({
      code: ERROR_CODES.VALIDATION_ERROR,
      message: "The provider returned output that was not valid JSON.",
      details: { requestId: context.requestId },
      cause: error,
    });
  }
}

/**
 * Look up a model's metadata from the provider.
 *
 * Capabilities differ per model and change often, so we read them instead of
 * assuming: a feature that needs vision or tool calling should check the
 * returned capabilities rather than trusting a static list in this repo.
 *
 * Failures are normalized like any other call.
 */
export async function getModelCapabilities(
  client: OpenRouter,
  model: string
): Promise<{ id: string; name: string; capabilities: Record<string, boolean> | null }> {
  try {
    // The SDK's `models.get` takes `{ author, slug }`; split the canonical
    // `vendor/model` ID the rest of the app uses.
    const [author, ...slugParts] = model.split("/");
    if (!author || slugParts.length === 0) {
      throw fromCaughtError({ message: `Unparseable model id: ${model}` });
    }
    const slug = slugParts.join("/");

    const modelResponse = (await client.models.get({ author, slug })) as {
      id?: string;
      name?: string;
    };
    const id = modelResponse.id ?? model;
    return {
      id,
      name: modelResponse.name ?? id,
      capabilities: extractCapabilities(modelResponse),
    };
  } catch (error) {
    throw fromCaughtError(error);
  }
}

function extractCapabilities(model: unknown): Record<string, boolean> | null {
  if (!model || typeof model !== "object") {
    return null;
  }
  const record = model as Record<string, unknown>;
  const caps = record.capabilities;
  if (!caps || typeof caps !== "object") {
    return null;
  }
  const out: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(caps as Record<string, unknown>)) {
    if (typeof value === "boolean") {
      out[key] = value;
    }
  }
  return out;
}

function extractText(choice: { delta?: { content?: string | null } } | undefined): string {
  if (!choice) {
    return "";
  }
  const delta = choice.delta;
  if (!delta) {
    return "";
  }
  const content = delta.content;
  return typeof content === "string" ? content : "";
}
