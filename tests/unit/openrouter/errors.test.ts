import { describe, expect, it } from "vitest";

import {
  fromCaughtError,
  normalizeOpenRouterError,
} from "@/lib/openrouter/errors";
import { AppError, appErrors } from "@/lib/errors/app-error";

describe("normalizeOpenRouterError", () => {
  it("maps a 401 to unauthenticated", () => {
    const error = normalizeOpenRouterError({
      statusCode: 401,
      body: "invalid api key",
    });
    expect(error).toBeInstanceOf(AppError);
    expect(error.code).toBe("UNAUTHENTICATED");
  });

  it("maps a 429 to rate limit", () => {
    const error = normalizeOpenRouterError({ statusCode: 429, body: "slow down" });
    expect(error.code).toBe("RATE_LIMIT_EXCEEDED");
  });

  it("maps a 402 to upstream with a credits hint", () => {
    const error = normalizeOpenRouterError({
      statusCode: 402,
      body: "insufficient credits",
    });
    expect(error.code).toBe("UPSTREAM_ERROR");
    expect(error.message).toMatch(/credits/i);
  });

  it("maps a 400 with a model rejection to invalid model", () => {
    const error = normalizeOpenRouterError({
      statusCode: 400,
      body: 'model "nope" not found',
    });
    expect(error.code).toBe("INVALID_MODEL");
  });

  it("maps a 404 to not found", () => {
    const error = normalizeOpenRouterError({ statusCode: 404 });
    expect(error.code).toBe("NOT_FOUND");
  });

  it("maps a 500 to upstream", () => {
    const error = normalizeOpenRouterError({ statusCode: 500, body: "boom" });
    expect(error.code).toBe("UPSTREAM_ERROR");
  });

  it("maps an abort to request timeout", () => {
    const error = normalizeOpenRouterError({ aborted: true });
    expect(error.code).toBe("REQUEST_TIMEOUT");
  });

  it("maps an unknown status to upstream", () => {
    const error = normalizeOpenRouterError({ statusCode: 418 });
    expect(error.code).toBe("UPSTREAM_ERROR");
  });

  it("maps a missing status to upstream (never reached provider)", () => {
    const error = normalizeOpenRouterError({ statusCode: undefined });
    expect(error.code).toBe("UPSTREAM_ERROR");
  });

  it("never includes the raw provider body in the message", () => {
    const error = normalizeOpenRouterError({
      statusCode: 500,
      body: "secret internal detail xyz",
    });
    expect(error.message).not.toContain("secret internal detail xyz");
  });
});

describe("fromCaughtError", () => {
  it("passes through AppError instances", () => {
    const original = appErrors.notFound("thing");
    expect(fromCaughtError(original)).toBe(original);
  });

  it("normalizes an SDK-like error object", () => {
    const error = fromCaughtError({ statusCode: 401, body: "bad" });
    expect(error.code).toBe("UNAUTHENTICATED");
  });

  it("normalizes an SDK-like Error with statusCode", () => {
    const error = new Error("provider down");
    Object.assign(error, { statusCode: 429, body: "limited" });
    expect(fromCaughtError(error).code).toBe("RATE_LIMIT_EXCEEDED");
  });

  it("normalizes a plain string", () => {
    expect(fromCaughtError("boom").code).toBe("UPSTREAM_ERROR");
  });

  it("normalizes an unknown throw value", () => {
    expect(fromCaughtError(undefined).code).toBe("UPSTREAM_ERROR");
  });

  it("marks an explicit abort as a timeout", () => {
    expect(fromCaughtError(new Error("aborted"), true).code).toBe("REQUEST_TIMEOUT");
  });
});