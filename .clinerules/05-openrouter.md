# 05 — OpenRouter

- Use the shared OpenRouter client in `src/lib/openrouter`. Never call OpenRouter directly from
  browser code.
- Validate model IDs against the server-side allowlist.
- Enforce generation limits (message length, output tokens, timeout) on every request.
- Never expose credentials, raw provider errors or internal exception messages to users.
- Do not bypass the rate limiter.
- Put domain-specific prompts in `src/features/**`, not in `src/lib/openrouter`.