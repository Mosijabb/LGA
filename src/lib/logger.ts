/**
 * Minimal structured logger.
 *
 * Kept deliberately dependency-free so the template has no logging runtime
 * dependency. Every line is a single JSON object with a stable `level`,
 * `message`, `timestamp` and an optional `context` map, which is enough for
 * Vercel/log aggregators to index without a library.
 *
 * Rules:
 *  - Never log secrets (the API key, full env). Callers are responsible.
 *  - Never log raw provider bodies at `info`; those may contain account ids.
 *  - `level: "debug"` is suppressed unless `LOG_LEVEL` allows it.
 */

export type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_ORDER: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

function currentThreshold(): number {
  const raw = process.env.LOG_LEVEL?.toLowerCase();
  if (raw === "debug" || raw === "info" || raw === "warn" || raw === "error") {
    return LEVEL_ORDER[raw];
  }
  // Default to info so production noise stays minimal.
  return LEVEL_ORDER.info;
}

export interface LogContext {
  /** Correlation id, e.g. the AI request id, to join log lines together. */
  requestId?: string;
  /** Route/operation that produced the log line. */
  route?: string;
  /** Structured key/values merged into the log record. */
  [key: string]: unknown;
}

function emit(
  level: LogLevel,
  message: string,
  context?: LogContext
): void {
  if (LEVEL_ORDER[level] < currentThreshold()) {
    return;
  }

  const record = {
    level,
    message,
    timestamp: new Date().toISOString(),
    ...(context ?? {}),
  };

  // Route through console so Vercel/Next capture stdout/stderr consistently.
  const line = JSON.stringify(record);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  debug: (message: string, context?: LogContext) => emit("debug", message, context),
  info: (message: string, context?: LogContext) => emit("info", message, context),
  warn: (message: string, context?: LogContext) => emit("warn", message, context),
  error: (message: string, context?: LogContext) => emit("error", message, context),
};

/** Remove secrets-like keys before logging (defence in depth). */
export function redact<T extends Record<string, unknown>>(
  value: T,
  keys: readonly string[] = ["apiKey", "api_key", "authorization", "token", "password"]
): T {
  // Compare case-insensitively so `API_KEY`/`apiKey`/etc. are all covered.
  const normalized = keys.map((k) => k.toLowerCase());
  const out: Record<string, unknown> = { ...value };
  for (const key of Object.keys(out)) {
    if (normalized.some((secret) => key.toLowerCase().includes(secret))) {
      out[key] = "[redacted]";
    }
  }
  return out as T;
}