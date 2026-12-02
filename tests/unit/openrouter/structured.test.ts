import { describe, expect, it } from "vitest";

import { completeChatStructured, type CompletionResult } from "@/lib/openrouter/service";
import { z } from "zod";

type FakeClient = { chat: { send: (...args: unknown[]) => Promise<unknown> } };

/** A fake `chat.send` that returns a canned completion (non-streaming). */
function fakeClientWithText(text: string) {
  const calls: Array<{ chatRequest: Record<string, unknown> }> = [];
  const client = {
    chat: {
      send: async (request: { chatRequest: Record<string, unknown> }) => {
        calls.push(request);
        return {
          model: "vendor/model",
          choices: [{ delta: { content: text } }],
          usage: { promptTokens: 3, completionTokens: 2, totalTokens: 5 },
          id: "gen-1",
        };
      },
    },
  };
  return { client: client as unknown as FakeClient, calls };
}

const context = {
  limits: { maxTokens: 100, maxMessageLength: 1000, timeoutMs: 5000 },
  requestId: "req-1",
};

const AnswerSchema = z.object({
  verdict: z.enum(["yes", "no"]),
  reason: z.string().min(1),
});

const responseSchema = {
  name: "answer",
  description: "A yes/no answer with a reason",
  schema: {
    type: "object",
    properties: {
      verdict: { type: "string", enum: ["yes", "no"] },
      reason: { type: "string" },
    },
    required: ["verdict", "reason"],
    additionalProperties: false,
  },
};

describe("completeChatStructured", () => {
  it("returns the validated object and forwards the JSON-schema response format", async () => {
    const { client, calls } = fakeClientWithText('{"verdict":"yes","reason":"It works"}');

    const result = await completeChatStructured(
      client,
      {
        model: "vendor/model",
        messages: [{ role: "user", content: "Is it ok?" }],
        responseSchema,
      },
      AnswerSchema,
      context
    );

    expect(result.text).toEqual({ verdict: "yes", reason: "It works" });
    expect(result.usage?.totalTokens).toBe(5);
    expect(result.requestId).toBe("req-1");

    // The provider request must carry the json_schema response format.
    const format = calls[0]?.chatRequest.responseFormat as {
      type: string;
      jsonSchema: { name: string; strict: boolean };
    };
    expect(format.type).toBe("json_schema");
    expect(format.jsonSchema.name).toBe("answer");
    expect(format.jsonSchema.strict).toBe(true);
  });

  it("strips a code fence before parsing", async () => {
    const { client } = fakeClientWithText('```json\n{"verdict":"no","reason":"Not ok"}\n```');

    const result = await completeChatStructured(client, {
      model: "vendor/model",
      messages: [{ role: "user", content: "Is it ok?" }],
      responseSchema,
    }, AnswerSchema, context);

    expect(result.text).toEqual({ verdict: "no", reason: "Not ok" });
  });

  it("throws a validation error when the output is not valid JSON", async () => {
    const { client } = fakeClientWithText("not json at all");

    await expect(
      completeChatStructured(client, {
        model: "vendor/model",
        messages: [{ role: "user", content: "Is it ok?" }],
        responseSchema,
      }, AnswerSchema, context)
    ).rejects.toThrow(/not valid JSON/i);
  });

  it("throws a validation error when the JSON does not match the schema", async () => {
    const { client } = fakeClientWithText('{"verdict":"maybe"}');

    await expect(
      completeChatStructured(client, {
        model: "vendor/model",
        messages: [{ role: "user", content: "Is it ok?" }],
        responseSchema,
      }, AnswerSchema, context)
    ).rejects.toThrow(/did not match the expected shape/i);
  });

  it("preserves the generic typing of the result", () => {
    const result: CompletionResult<{ verdict: "yes" | "no"; reason: string }> | null = null;
    expect(result).toBeNull();
  });
});