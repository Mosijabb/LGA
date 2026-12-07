// ---------------------------------------------------------------------------
// Central server-environment validation (run once at startup)
// ---------------------------------------------------------------------------
// The one catalogue of every server variable, its type and the cross-field
// rules between them (modelled on MosiTemplate's src/lib/env/validate.ts).
// Typed runtime readers stay next to their subsystem (`./app.ts`, `./index.ts`,
// `lib/ai/rate-limit/config.ts`); this module makes a bad deployment fail FAST
// with a readable list instead of failing on the first request:
//
//  - `src/instrumentation.ts` calls `validateServerEnv()` at server start and
//    refuses to start in production when there are errors (fail closed).
//  - Messages name variables but NEVER print their values.
//
// Deliberately free of `server-only` so `instrumentation.ts` can import it; it
// reads only the env object it is given and returns no values.
import { z } from "zod";

const optionalTrimmed = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim();
    return trimmed ? trimmed : undefined;
  });

const booleanFlag = optionalTrimmed.refine((v) => v === undefined || /^(true|false|1|0)$/i.test(v), {
  message: 'must be "true" or "false"',
});

const positiveInt = optionalTrimmed.refine((v) => v === undefined || (/^\d+$/.test(v) && Number(v) > 0), {
  message: "must be a positive integer",
});

const absoluteUrl = optionalTrimmed.refine(
  (v) => {
    if (v === undefined) return true;
    try {
      new URL(v);
      return true;
    } catch {
      return false;
    }
  },
  { message: "must be an absolute URL" }
);

const postgresUrl = optionalTrimmed.refine((v) => v === undefined || /^postgres(ql)?:\/\//.test(v), {
  message: "must be a postgresql:// connection string",
});

const serverEnvSchema = z.object({
  // --- Public (inlined into the client bundle at build time) ---------------
  NEXT_PUBLIC_APP_NAME: optionalTrimmed,
  NEXT_PUBLIC_APP_URL: absoluteUrl,
  // --- Database --------------------------------------------------------------
  DATABASE_URL: postgresUrl,
  DIRECT_URL: postgresUrl,
  // --- Auth / secrets ----------------------------------------------------------
  LGA_SESSION_SECRET: optionalTrimmed,
  LGA_ENCRYPTION_KEY: optionalTrimmed,
  LGA_SHARED_WORKSPACE: booleanFlag,
  // --- Storage -----------------------------------------------------------------
  LGA_STORAGE_DRIVER: optionalTrimmed.refine((v) => v === undefined || v === "blob" || v === "fs", {
    message: 'must be "blob" or "fs"',
  }),
  BLOB_READ_WRITE_TOKEN: optionalTrimmed,
  LGA_READ_WRITE_TOKEN: optionalTrimmed,
  LGA_UPLOAD_ROOT: optionalTrimmed,
  LGA_DATA_DIR: optionalTrimmed,
  LGA_CV_MAX_UPLOAD_BYTES: positiveInt,
  // --- Bootstrap / seed ----------------------------------------------------------
  LGA_ADMIN_EMAIL: optionalTrimmed.refine((v) => v === undefined || z.string().email().safeParse(v).success, {
    message: "must be an email address",
  }),
  LGA_ADMIN_PASSWORD: optionalTrimmed.refine((v) => v === undefined || v.length >= 12, {
    message: "must be at least 12 characters",
  }),
  LGA_SEED_DEV: booleanFlag,
  // --- OpenRouter / AI -------------------------------------------------------------
  OPENROUTER_API_KEY: optionalTrimmed,
  OPENROUTER_DEFAULT_MODEL: optionalTrimmed,
  OPENROUTER_ALLOWED_MODELS: optionalTrimmed,
  OPENROUTER_SITE_URL: absoluteUrl,
  OPENROUTER_APP_NAME: optionalTrimmed,
  OPENROUTER_TIMEOUT_MS: positiveInt,
  OPENROUTER_MOCK: optionalTrimmed,
  AI_API_ENABLED: booleanFlag,
  AI_DEMO_ENABLED: booleanFlag,
  MAX_CHAT_MESSAGE_LENGTH: positiveInt,
  MAX_CHAT_TOKENS: positiveInt,
  // --- Rate limiting --------------------------------------------------------------------
  RATE_LIMIT_PREFIX: optionalTrimmed,
  RATE_LIMIT_MAX: positiveInt,
  RATE_LIMIT_WINDOW_MS: positiveInt,
  RATE_LIMIT_PERSISTENT: booleanFlag,
  UPSTASH_REDIS_REST_URL: absoluteUrl.refine((v) => v === undefined || v.startsWith("https://"), {
    message: "must be an https:// URL",
  }),
  UPSTASH_REDIS_REST_TOKEN: optionalTrimmed,
  // --- Logging ---------------------------------------------------------------------------
  LOG_LEVEL: optionalTrimmed.refine((v) => v === undefined || /^(debug|info|warn|error)$/i.test(v), {
    message: 'must be one of "debug", "info", "warn", "error"',
  }),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export interface EnvValidationResult {
  ok: boolean;
  /** Problems that make the configuration invalid (fatal in production). */
  errors: string[];
  /** Suspicious-but-allowed settings. */
  warnings: string[];
}

/** Public variable names that look like they carry a secret. */
const SECRET_LIKE_PUBLIC = /^NEXT_PUBLIC_.*(KEY|SECRET|TOKEN|PASSWORD|PRIVATE)/i;

const isTrue = (v: string | undefined) => v !== undefined && /^(true|1)$/i.test(v);

/** Same rule as `lib/workspace/access-mode.ts` `isProductionRuntime`. */
function isProduction(env: NodeJS.ProcessEnv): boolean {
  return env.NODE_ENV === "production" || env.VERCEL_ENV === "production";
}

/** Validate a server environment. Pure: pass any env-shaped object. */
export function validateServerEnv(env: NodeJS.ProcessEnv = process.env): EnvValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const production = isProduction(env);

  const parsed = serverEnvSchema.safeParse(env);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push(`${issue.path.join(".")} ${issue.message}.`);
    }
  }

  for (const name of Object.keys(env)) {
    if (SECRET_LIKE_PUBLIC.test(name) && env[name]) {
      errors.push(
        `${name} looks like a secret but is prefixed NEXT_PUBLIC_, so it is inlined into the browser bundle. Rename it without the prefix.`
      );
    }
  }

  if (!parsed.success) return { ok: false, errors, warnings };
  const data = parsed.data;

  // --- Required in production (fail closed) ------------------------------------
  if (production) {
    if (!data.DATABASE_URL) errors.push("DATABASE_URL is required in production.");
    if (!data.LGA_SESSION_SECRET) {
      errors.push("LGA_SESSION_SECRET is required in production (sign-in fails without it). Generate: openssl rand -hex 32.");
    }
    if (!data.LGA_ENCRYPTION_KEY) {
      errors.push("LGA_ENCRYPTION_KEY is required in production (encrypts source/provider keys). Generate: openssl rand -base64 32.");
    }
    if (!data.DIRECT_URL) {
      warnings.push("DIRECT_URL is not set; `prisma migrate deploy` needs the direct (non-pooled) Neon URL.");
    }
    if (data.LGA_SHARED_WORKSPACE !== undefined) {
      warnings.push("LGA_SHARED_WORKSPACE is ignored in production: sign-in is always required.");
    }
    if (data.OPENROUTER_MOCK) {
      errors.push("OPENROUTER_MOCK must not be set in production.");
    }
    if (isTrue(data.LGA_SEED_DEV)) {
      warnings.push("LGA_SEED_DEV is set in production; the development seed refuses to run there.");
    }
  }

  if (data.LGA_SESSION_SECRET && data.LGA_SESSION_SECRET.length < 32) {
    errors.push("LGA_SESSION_SECRET must be at least 32 characters.");
  }
  if (data.LGA_ENCRYPTION_KEY && data.LGA_ENCRYPTION_KEY.length < 32) {
    errors.push("LGA_ENCRYPTION_KEY must be at least 32 characters (base64 or hex of 32 random bytes).");
  }
  if (data.LGA_SESSION_SECRET && data.LGA_SESSION_SECRET === data.LGA_ENCRYPTION_KEY) {
    errors.push("LGA_SESSION_SECRET and LGA_ENCRYPTION_KEY must be different values.");
  }

  // --- Storage ---------------------------------------------------------------------
  const blobToken = data.BLOB_READ_WRITE_TOKEN ?? data.LGA_READ_WRITE_TOKEN;
  if (data.LGA_STORAGE_DRIVER === "blob" && !blobToken) {
    errors.push("LGA_STORAGE_DRIVER=blob requires BLOB_READ_WRITE_TOKEN.");
  }
  if (data.LGA_STORAGE_DRIVER === "fs" && env.VERCEL) {
    errors.push("LGA_STORAGE_DRIVER=fs is not allowed on Vercel (its filesystem is ephemeral); use blob.");
  }
  if (production && !blobToken && data.LGA_STORAGE_DRIVER !== "fs") {
    warnings.push(
      "No document storage configured (BLOB_READ_WRITE_TOKEN unset): CV import is unavailable until a Vercel Blob store is connected."
    );
  }

  // --- AI ----------------------------------------------------------------------------
  const aiEnabled = isTrue(data.AI_API_ENABLED);
  if (aiEnabled) {
    if (!data.OPENROUTER_API_KEY && !data.OPENROUTER_MOCK) {
      errors.push("OPENROUTER_API_KEY is required when AI_API_ENABLED=true.");
    }
    if (!data.OPENROUTER_DEFAULT_MODEL || !data.OPENROUTER_ALLOWED_MODELS) {
      errors.push("OPENROUTER_DEFAULT_MODEL and OPENROUTER_ALLOWED_MODELS are required when AI_API_ENABLED=true.");
    } else {
      const allowed = data.OPENROUTER_ALLOWED_MODELS.split(",").map((m) => m.trim()).filter(Boolean);
      if (!allowed.includes(data.OPENROUTER_DEFAULT_MODEL)) {
        errors.push("OPENROUTER_DEFAULT_MODEL is not listed in OPENROUTER_ALLOWED_MODELS.");
      }
    }
  }

  // --- Rate limiting ---------------------------------------------------------------------
  const upstashUrl = Boolean(data.UPSTASH_REDIS_REST_URL);
  const upstashToken = Boolean(data.UPSTASH_REDIS_REST_TOKEN);
  if (upstashUrl !== upstashToken) {
    errors.push("UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must be set together.");
  }
  if (production && !(upstashUrl && upstashToken)) {
    if (aiEnabled && isTrue(data.RATE_LIMIT_PERSISTENT)) {
      warnings.push(
        "Rate limiter: UPSTASH_REDIS_REST_URL/TOKEN are not set, so the AI rate limit is IN-MEMORY per server instance (RATE_LIMIT_PERSISTENT=true override). On serverless this is not an effective limit."
      );
    } else if (aiEnabled) {
      warnings.push(
        "Rate limiter: UPSTASH_REDIS_REST_URL/TOKEN are not set; AI endpoints will refuse requests until a persistent limiter is configured."
      );
    } else {
      warnings.push(
        "Rate limiter: UPSTASH_REDIS_REST_URL/TOKEN are not set; the limiter falls back to in-memory (only relevant once AI_API_ENABLED=true)."
      );
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

/** Human-readable multi-line report (names only, never values). */
export function formatEnvReport(result: EnvValidationResult): string {
  const lines: string[] = [];
  if (result.errors.length > 0) {
    lines.push("Invalid environment configuration:");
    lines.push(...result.errors.map((e) => `  - ${e}`));
  }
  if (result.warnings.length > 0) {
    lines.push("Environment warnings:");
    lines.push(...result.warnings.map((w) => `  - ${w}`));
  }
  if (lines.length > 0) lines.push("See .env.example and SHIP_CHECKLIST.md for the full list of variables.");
  return lines.join("\n");
}
