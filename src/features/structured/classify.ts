import { z } from "zod";

/**
 * A domain feature: classify a piece of text as a support topic and sentiment.
 *
 * Per the architecture, domain prompts and schemas live in `src/features/**`,
 * never in `src/lib/openrouter`. The route (in `app/`) wires this prompt to the
 * shared, server-only service.
 */
export const classifySchema = z.object({
  topic: z.enum(["billing", "account", "bug", "other"]),
  sentiment: z.enum(["positive", "neutral", "negative"]),
  summary: z.string().min(1).max(280),
});

export type ClassifyResult = z.infer<typeof classifySchema>;

/** The JSON-Schema descriptor sent to the provider. */
export const classifyResponseSchema = {
  name: "classify",
  description: "Classify the text into a support topic and sentiment.",
  schema: {
    type: "object",
    properties: {
      topic: { type: "string", enum: ["billing", "account", "bug", "other"] },
      sentiment: { type: "string", enum: ["positive", "neutral", "negative"] },
      summary: { type: "string" },
    },
    required: ["topic", "sentiment", "summary"],
    additionalProperties: false,
  },
} as const;

export function classifyPrompt(text: string): string {
  return [
    "Classify the customer message below.",
    "Choose the most specific topic and sentiment.",
    "Write a one-sentence summary.",
    "",
    "Message:",
    text,
  ].join("\n");
}