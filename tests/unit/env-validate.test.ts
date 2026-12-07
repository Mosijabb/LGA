import { describe, expect, it } from "vitest";

import { formatEnvReport, validateServerEnv } from "@/lib/env/validate";

const SESSION = "s".repeat(64);
const KEY = "k".repeat(44);

const prod = (extra: Record<string, string | undefined> = {}) =>
  ({
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://u:p@host/db",
    DIRECT_URL: "postgresql://u:p@host/db",
    LGA_SESSION_SECRET: SESSION,
    LGA_ENCRYPTION_KEY: KEY,
    BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_x",
    UPSTASH_REDIS_REST_URL: "https://x.upstash.io",
    UPSTASH_REDIS_REST_TOKEN: "t",
    ...extra,
  }) as unknown as NodeJS.ProcessEnv;

describe("validateServerEnv", () => {
  it("accepts a complete production configuration without warnings", () => {
    expect(validateServerEnv(prod())).toEqual({ ok: true, errors: [], warnings: [] });
  });

  it.each(["DATABASE_URL", "LGA_SESSION_SECRET", "LGA_ENCRYPTION_KEY"])("fails closed in production without %s", (name) => {
    const result = validateServerEnv(prod({ [name]: undefined }));
    expect(result.ok).toBe(false);
    expect(result.errors.join("\n")).toContain(name);
  });

  it("does not require production secrets in development", () => {
    expect(validateServerEnv({ NODE_ENV: "development" } as unknown as NodeJS.ProcessEnv).ok).toBe(true);
  });

  it("treats VERCEL_ENV=production as production", () => {
    const result = validateServerEnv({ NODE_ENV: "development", VERCEL_ENV: "production" } as unknown as NodeJS.ProcessEnv);
    expect(result.ok).toBe(false);
  });

  it("rejects weak or reused secrets and malformed values", () => {
    expect(validateServerEnv(prod({ LGA_SESSION_SECRET: "short" })).ok).toBe(false);
    expect(validateServerEnv(prod({ LGA_ENCRYPTION_KEY: SESSION })).errors.join()).toMatch(/must be different/);
    expect(validateServerEnv(prod({ DATABASE_URL: "mysql://x" })).ok).toBe(false);
    expect(validateServerEnv(prod({ AI_API_ENABLED: "yes" })).ok).toBe(false);
    expect(validateServerEnv(prod({ LGA_STORAGE_DRIVER: "s3" })).ok).toBe(false);
  });

  it("requires Upstash URL and token together, https only", () => {
    expect(validateServerEnv(prod({ UPSTASH_REDIS_REST_TOKEN: undefined })).ok).toBe(false);
    expect(validateServerEnv(prod({ UPSTASH_REDIS_REST_URL: "http://x.upstash.io" })).ok).toBe(false);
  });

  it("warns at startup when production runs without a persistent rate limiter", () => {
    const result = validateServerEnv(
      prod({ UPSTASH_REDIS_REST_URL: undefined, UPSTASH_REDIS_REST_TOKEN: undefined, AI_API_ENABLED: "true", OPENROUTER_API_KEY: "x", OPENROUTER_DEFAULT_MODEL: "m", OPENROUTER_ALLOWED_MODELS: "m", RATE_LIMIT_PERSISTENT: "true" })
    );
    expect(result.ok).toBe(true);
    expect(result.warnings.join("\n")).toMatch(/IN-MEMORY/);
  });

  it("checks AI cross-field rules", () => {
    expect(validateServerEnv(prod({ AI_API_ENABLED: "true" })).errors.join()).toMatch(/OPENROUTER_API_KEY/);
    expect(
      validateServerEnv(prod({ AI_API_ENABLED: "true", OPENROUTER_API_KEY: "x", OPENROUTER_DEFAULT_MODEL: "a", OPENROUTER_ALLOWED_MODELS: "b" })).errors.join()
    ).toMatch(/not listed/);
  });

  it("refuses secret-looking NEXT_PUBLIC_ variables", () => {
    expect(validateServerEnv(prod({ NEXT_PUBLIC_API_KEY: "x" })).ok).toBe(false);
  });

  it("never prints values, only names", () => {
    const secret = "postgresql-but-wrong-scheme-SECRETVALUE";
    const result = validateServerEnv(prod({ DATABASE_URL: secret, LGA_SESSION_SECRET: "tooShortSECRET" }));
    const report = formatEnvReport(result);
    expect(report).toContain("DATABASE_URL");
    expect(report).not.toContain("SECRETVALUE");
  });
});
