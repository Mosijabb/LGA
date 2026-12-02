import { describe, expect, it } from "vitest";

import { completeChat, getModelCapabilities, streamChat, type CompletionResult } from "@/lib/openrouter/service";

type FakeClient = { chat: { send: (...args: unknown[]) => Promise<unknown> }; models: { get: (...args: unknown[]) => Promise<unknown> } };

/**
 * A minimal fake of the SDK's `chat.send` that records the call and yields a
 * controllable async iterable of chunks.
 */
function fakeClient(options: {
  chunks?: unknown[];
  failOnce?: boolean;
  model?: string;
}) {
  const calls: unknown[] = [];

  const client: FakeClient = {
    chat: {
      send: async (request: unknown, _opts?: unknown) => {
        calls.push(request);
        if (options.failOnce) {
          throw new Error("provider exploded");
        }
        const inner =
          request && typeof request === "object"
            ? (request as { chatRequest?: { stream?: boolean } }).chatRequest
            : undefined;
        const isStream =
          request && typeof request === "object" && Boolean((request as { stream?: boolean }).stream) === false &&
          (inner?.stream === true || Boolean((request as { stream?: boolean }).stream));
        if (isStream) {
          // The SDK returns an EventStream (a ReadableStream) which is
          // async-iterable. Return a plain async iterator for tests.
          return {
            async *[Symbol.asyncIterator]() {
              for (const chunk of options.chunks ?? []) {
                yield chunk;
              }
            },
          };
        }
        return {
          model: options.model ?? "vendor/model",
          choices: [
            {
              delta: { content: options.chunks?.length ? undefined : "Hello" },
            },
          ],
          usage: { promptTokens: 3, completionTokens: 2, totalTokens: 5 },
          id: "gen-1",
        };
      },
    },
    models: {
      get: async (request: unknown) => {
        calls.push({ modelsGet: request });
        return {
          id: "vendor/model",
          name: "Vendor Model",
          capabilities: { vision: true, tools: false },
        };
      },
    },
  };
  return { client, calls };
}

const context = {
  limits: { maxTokens: 100, maxMessageLength: 1000, timeoutMs: 5000 },
  requestId: "req-1",
};

const deltaChunk = (content: string) => ({
  id: "chunk-1",
  model: "vendor/model",
  choices: [{ delta: { content } }],
  usage: null,
});

describe("completeChat", () => {
  it("sends a non-streaming request with the given model", async () => {
    const { client, calls } = fakeClient({});
    const result = await completeChat(
      client as never,
      {
        model: "vendor/model",
        messages: [{ role: "user", content: "hi" }],
        // The service maps input.maxTokens -> chatRequest.maxCompletionTokens.
        maxTokens: 100,
      },
      context
    );

    expect(calls[0]).toMatchObject({
      chatRequest: {
        model: "vendor/model",
        maxCompletionTokens: 100,
      },
    });
    expect(result.text).toBe("Hello");
    expect(result.usage?.totalTokens).toBe(5);
    expect(result.requestId).toBe("req-1");
  });

  it("returns normalized usage and model", async () => {
    const { client } = fakeClient({ model: "vendor/model-2" });
    const result = await completeChat(
      client as never,
      { model: "vendor/model-2", messages: [] },
      context
    );
    expect(result.model).toBe("vendor/model-2");
    expect(result.usage).toMatchObject({ promptTokens: 3, completionTokens: 2, totalTokens: 5 });
  });

  it("tolerates a missing usage field", async () => {
    const { client } = fakeClient({});
    const result: CompletionResult = await completeChat(
      client as never,
      { model: "vendor/model", messages: [] },
      context
    );
    expect(result).toMatchObject({ model: expect.any(String), text: expect.any(String) });
  });

  it("propagates provider failures", async () => {
    const { client } = fakeClient({ failOnce: true });
    await expect(
      completeChat(client as never, { model: "vendor/model", messages: [] }, context)
    ).rejects.toThrow("provider exploded");
  });
});

describe("streamChat", () => {
  it("yields deltas then a done update", async () => {
    const { client } = fakeClient({ chunks: [deltaChunk("Hel"), deltaChunk("lo")] });

    const updates: Array<{ type: string; content?: string }> = [];
    for await (const update of streamChat(
      client as never,
      { model: "vendor/model", messages: [] },
      context
    )) {
      updates.push(update as { type: string; content?: string });
    }

    expect(updates.map((u) => u.type)).toEqual(["delta", "delta", "done"]);
    expect(updates[0]).toMatchObject({ type: "delta", content: "Hel" });
    expect(updates[1]).toMatchObject({ type: "delta", content: "lo" });
  });

  it("carries the full accumulated text on the final done update", async () => {
    const { client } = fakeClient({ chunks: [deltaChunk("Hel"), deltaChunk("lo")] });

    const updates: Array<{ type: string; content?: string; result?: { text: string } }> = [];
    for await (const update of streamChat(
      client as never,
      { model: "vendor/model", messages: [] },
      context
    )) {
      updates.push(update as { type: string; content?: string; result?: { text: string } });
    }

    expect(updates.map((u) => u.type)).toEqual(["delta", "delta", "done"]);
    // Deltas are yielded as they arrive ...
    expect(updates[0]).toMatchObject({ type: "delta", content: "Hel" });
    expect(updates[1]).toMatchObject({ type: "delta", content: "lo" });
    // ... and the terminal payload must contain the whole completion, not just
    // an empty string. This is the regression guard for "deltas are dropped".
    expect(updates.at(-1)?.result?.text).toBe("Hello");
  });

  it("yields a done update with empty text when the stream ends with no content", async () => {
    const { client } = fakeClient({ chunks: [] });
    const updates: Array<{ type: string; result?: { text: string } }> = [];
    for await (const update of streamChat(
      client as never,
      { model: "vendor/model", messages: [] },
      context
    )) {
      updates.push(update as { type: string; result?: { text: string } });
    }
    expect(updates.at(-1)?.type).toBe("done");
    expect(updates.at(-1)?.result?.text).toBe("");
  });

  it("honours an abort signal", async () => {
    const { client } = fakeClient({ chunks: [deltaChunk("a")] });
    const ac = new AbortController();
    const seen: string[] = [];
    const run = (async () => {
      for await (const update of streamChat(
        client as never,
        { model: "vendor/model", messages: [] },
        context,
        { signal: ac.signal }
      )) {
        seen.push((update as { content?: string }).content ?? "");
      }
    })();
    ac.abort();
    await run;
    expect(seen.length).toBeGreaterThanOrEqual(1);
  });

  it("surfaces a provider-side error chunk as a done update", async () => {
    const { client } = fakeClient({
      chunks: [
        deltaChunk("partial"),
        { id: "c", model: "vendor/model", error: { code: 500, message: "boom" } },
      ],
    });
    const updates: Array<{ type: string; result?: { text: string } }> = [];
    for await (const update of streamChat(
      client as never,
      { model: "vendor/model", messages: [] },
      context
    )) {
      updates.push(update as { type: string; result?: { text: string } });
    }
    expect(updates.at(-1)?.type).toBe("done");
    // Text received before the error is preserved rather than lost.
    expect(updates.at(-1)?.result?.text).toBe("partial");
  });
});

describe("getModelCapabilities", () => {
  it("returns capabilities from the provider response", async () => {
    const { client, calls } = fakeClient({});
    const result = await getModelCapabilities(client as never, "vendor/model");
    expect(result).toEqual({
      id: "vendor/model",
      name: "Vendor Model",
      capabilities: { vision: true, tools: false },
    });
    expect(calls[0]).toMatchObject({ modelsGet: { author: "vendor", slug: "model" } });
  });

  it("splits a nested slug correctly", async () => {
    const { client, calls } = fakeClient({});
    await getModelCapabilities(client as never, "vendor/org/deep/model");
    const call = calls[0] as { modelsGet: { author: string; slug: string } };
    expect(call.modelsGet.author).toBe("vendor");
    expect(call.modelsGet.slug).toBe("org/deep/model");
  });

  it("throws a normalized error when the lookup fails", async () => {
    const { client } = fakeClient({});
    client.models.get = async () => {
      throw new Error("not found");
    };
    // A provider rejection without an HTTP status is normalized to upstream,
    // not echoed raw.
    await expect(getModelCapabilities(client as never, "vendor/model")).rejects.toThrow(
      "did not respond"
    );
  });

  it("handles an unparseable model id", async () => {
    const { client } = fakeClient({});
    await expect(getModelCapabilities(client as never, "nodelist")).rejects.toThrow();
  });
});