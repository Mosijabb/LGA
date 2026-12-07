/**
 * The shared OpenRouter integration.
 *
 * # The one rule
 *
 * **No application component ever talks to OpenRouter directly.** Every AI
 * request — from the demo playground or from any future application — flows
 * through this module, which owns authentication, model allowlisting,
 * generation limits, streaming, retries and error normalization. Application
 * code supplies prompts and business logic; this module supplies the gateway.
 *
 * The SDK's `OpenRouter` client is constructed in `client.ts`, lazily and on
 * the server only. There is no browser-reachable path to a key.
 */
import "server-only";

export {
  createOpenRouterClient,
  getOpenRouterClient,
  resetOpenRouterClient,
  type OpenRouterClient,
} from "./client";
export {
  resolveModel,
  resolveOpenRouterConfig,
  type GenerationLimits,
  type OpenRouterChatRequest,
  type OpenRouterMessage,
} from "./config";
export {
  DEFAULT_MODEL_FALLBACK,
  isModelAllowed,
  resolveAllowedModels,
  type OpenRouterModelId,
} from "./models";
export { fromCaughtError, normalizeOpenRouterError } from "./errors";
export type {
  CompletionResult,
  OpenRouterStreamChunk,
  ServiceContext,
  StreamDelta,
  StreamUpdate,
} from "./service";
export { completeChat, completeChatStructured, getModelCapabilities, streamChat } from "./service";
