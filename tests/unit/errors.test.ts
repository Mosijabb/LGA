import { describe, expect, it } from "vitest";

import { AppError, appErrors, toAppError } from "@/lib/errors/app-error";
import { ERROR_CODES } from "@/lib/errors/error-codes";

describe("AppError", () => {
  it("carries its code, message and status", () => {
    const error = new AppError({ code: ERROR_CODES.VALIDATION_ERROR });
    expect(error.name).toBe("AppError");
    expect(error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    expect(error.message).toBe(ERROR_CODES.VALIDATION_ERROR ? "Please check your input and try again." : "");
    expect(error.status).toBe(400);
    expect(error.isInternal).toBe(false);
  });

  it("uses a custom message when provided", () => {
    const error = new AppError({ code: ERROR_CODES.INVALID_MODEL, message: "Pick a real model." });
    expect(error.message).toBe("Pick a real model.");
    expect(error.status).toBe(400);
  });

  it("is flagged internal for INTERNAL_ERROR", () => {
    const error = new AppError({ code: ERROR_CODES.INTERNAL_ERROR });
    expect(error.isInternal).toBe(true);
    expect(error.message).toBe("Something went wrong. Please try again.");
  });

  it("preserves a cause for server-side logging", () => {
    const cause = new Error("provider exploded");
    const error = new AppError({ code: ERROR_CODES.UPSTREAM_ERROR, cause });
    expect(error.cause).toBe(cause);
  });
});

describe("appErrors constructors", () => {
  it("maps each helper to its canonical code and status", () => {
    expect(appErrors.notFound().code).toBe(ERROR_CODES.NOT_FOUND);
    expect(appErrors.notFound().status).toBe(404);
    expect(appErrors.rateLimit().status).toBe(429);
    expect(appErrors.unauthenticated().status).toBe(401);
    expect(appErrors.forbidden().status).toBe(403);
    expect(appErrors.payloadTooLarge().status).toBe(413);
    expect(appErrors.serviceDisabled().status).toBe(503);
    expect(appErrors.internal().status).toBe(500);
  });

  it("marks internal errors so messages are never leaked", () => {
    expect(appErrors.internal(new Error("secret detail")).isInternal).toBe(true);
    expect(appErrors.notFound().isInternal).toBe(false);
  });
});

describe("toAppError", () => {
  it("passes AppError instances through unchanged", () => {
    const original = appErrors.notFound();
    expect(toAppError(original)).toBe(original);
  });

  it("normalizes arbitrary throws to INTERNAL_ERROR", () => {
    const error = toAppError(new Error("db password: hunter2"));
    expect(error.code).toBe(ERROR_CODES.INTERNAL_ERROR);
    expect(error.isInternal).toBe(true);
    // The raw error detail stays on `cause` for logging but is not the message.
    expect(error.message).toBe("Something went wrong. Please try again.");
    expect(error.cause).toBeInstanceOf(Error);
  });

  it("normalizes thrown strings and unknown values", () => {
    expect(toAppError("boom").code).toBe(ERROR_CODES.INTERNAL_ERROR);
    expect(toAppError(undefined).code).toBe(ERROR_CODES.INTERNAL_ERROR);
  });
});
