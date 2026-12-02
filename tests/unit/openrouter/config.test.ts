import { describe, expect, it } from "vitest";

import { resolveAllowedModels, toModelId } from "@/lib/openrouter/models";
import { resolveOpenRouterConfig, resolveModel, parseChatRequest } from "@/lib/openrouter/config";
import { AppError } from "@/lib/errors/app-error";

/** Minimal env with no secrets. */
function baseEnv(overrides: Record<string, string | undefined> = {}): NodeJS.ProcessEnv {
  return {
    OPENROUTER_API_KEY: "sk-test-key",
    OPENROUTER_DEFAULT_MODEL: "openrouter/auto",
    OPENROUTER_ALLOWED_MODELS: "openai/gpt-4.1,google/gemini-2.0-flash,openrouter/auto",
    OPENROUTER_SITE_URL: "https://example.com",
    OPENROUTER_APP_NAME: "MosiTpl",
    OPENROUTER_TIMEOUT_MS: "5000",
    MAX_CHAT_TOKENS: "512",
    MAX_CHAT_MESSAGE_LENGTH: "1000",
    ...overrides,
  } as NodeJS.ProcessEnv;
}

describe("resolveOpenRouterConfig", () => {
  it("reads and caps the generation limits", () => {
    const config = resolveOpenRouterConfig(baseEnv());
    expect(config.limits.maxTokens).toBe(512);
    expect(config.limits.maxMessageLength).toBe(1000);
    expect(config.limits.timeoutMs).toBe(5000);
  });

  it("clamps values to safe bounds", () => {
    const config = resolveOpenRouterConfig(
      baseEnv({ MAX_CHAT_TOKENS: "999999", MAX_CHAT_MESSAGE_LENGTH: "1" })
    );
    expect(config.limits.maxTokens).toBe(16_384);
    expect(config.limits.maxMessageLength).toBe(1);
  });

  it("falls back to defaults when numbers are invalid", () => {
    const config = resolveOpenRouterConfig(
      baseEnv({ OPENROUTER_TIMEOUT_MS: "not-a-number" })
    );
    expect(config.limits.timeoutMs).toBe(30_000);
  });

  it("treats a missing key as disabled", () => {
    const config = resolveOpenRouterConfig(baseEnv({ OPENROUTER_API_KEY: "" }));
    expect(config.apiKey).toBe("");
    expect(config.enabled).toBe(false);
  });

  it("preserves site url and app name as headers", () => {
    const config = resolveOpenRouterConfig(baseEnv());
    expect(config.siteUrl).toBe("https://example.com");
    expect(config.appName).toBe("MosiTpl");
  });

  it("rejects a default model that is not on the allowlist", () => {
    expect(() =>
      resolveOpenRouterConfig(
        baseEnv({ OPENROUTER_DEFAULT_MODEL: "anthropic/claude-3", OPENROUTER_ALLOWED_MODELS: "openai/gpt-4.1" })
      )
    ).toThrow(AppError);
  });
});

describe("resolveModel", () => {
  const config = resolveOpenRouterConfig(baseEnv());

  it("uses the default when no model is requested", () => {
    expect(resolveModel(undefined, config)).toBe("openrouter/auto");
  });

  it("accepts an allowed model", () => {
    expect(resolveModel("google/gemini-2.0-flash", config)).toBe("google/gemini-2.0-flash");
  });

  it("rejects a model outside the allowlist", () => {
    expect(() => resolveModel("anthropic/claude-3", config)).toThrow(AppError);
  });

  it("trims whitespace around a valid model", () => {
    expect(resolveModel("  openai/gpt-4.1  ", config)).toBe("openai/gpt-4.1");
  });
});

describe("parseChatRequest", () => {
  it("accepts a well-formed request", () => {
    const parsed = parseChatRequest({
      model: "openrouter/auto",
      messages: [{ role: "user", content: "hello" }],
      temperature: 0.5,
    });
    expect(parsed.messages).toHaveLength(1);
    expect(parsed.temperature).toBe(0.5);
  });

  it("rejects empty messages", () => {
    expect(() =>
      parseChatRequest({ messages: [] })
    ).toThrow();
  });

  it("rejects an invalid role", () => {
    expect(() =>
      parseChatRequest({
        messages: [{ role: "tool", content: "x" }],
      })
    ).toThrow();
  });

  it("rejects an over-long message", () => {
    expect(() =>
      parseChatRequest({
        messages: [{ role: "user", content: "x".repeat(100_001) }],
      })
    ).toThrow();
  });

  it("rejects non-string content", () => {
    expect(() =>
      parseChatRequest({
        messages: [{ role: "user", content: 42 }],
      })
    ).toThrow();
  });
});

describe("resolveAllowedModels", () => {
  it("adds fallback models when the env is empty", () => {
    const allowed = resolveAllowedModels(undefined);
    expect(allowed.length).toBeGreaterThan(0);
    expect(allowed[0]).toBe("openrouter/auto");
  });

  it("deduplicates while preserving order", () => {
    const allowed = resolveAllowedModels(
      "openai/gpt-4.1, openai/gpt-4.1 , google/gemini-2.0-flash"
    );
    expect(allowed).toContain("openai/gpt-4.1");
    expect(allowed.filter((m) => m === "openai/gpt-4.1")).toHaveLength(1);
  });

  it("trims each entry", () => {
    const allowed = resolveAllowedModels("  openai/gpt-4.1  ,  openrouter/auto  ");
    expect(allowed).toContain("openai/gpt-4.1");
  });
});

describe("toModelId", () => {
  it("preserves the string value", () => {
    const id = toModelId("vendor/model");
    expect(id).toBe("vendor/model");
  });
});
