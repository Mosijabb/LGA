import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";

import { toDbError, isDbUnavailable } from "@/lib/db/errors";
import { AppError, ERROR_CODES } from "@/lib/errors"; // ERROR_CODES re-exported from errors/index

function knownRequest(code: string, meta?: unknown): Prisma.PrismaClientKnownRequestError {
  // Construct with the required shape; the message/visit are not used by toDbError.
  return new Prisma.PrismaClientKnownRequestError("prisma error", {
    code,
    clientVersion: "test",
    meta,
  });
}

describe("toDbError", () => {
  it("passes AppError through unchanged", () => {
    const original = new AppError({ code: ERROR_CODES.VALIDATION_ERROR, message: "custom" });
    expect(toDbError(original)).toBe(original);
  });

  it("maps P2002 (unique constraint) to a validation error", () => {
    const error = toDbError(knownRequest("P2002", { target: ["email"] }));
    expect(error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    expect(error.message).toMatch(/already exists/i);
  });

  it("maps P2025 (record not found) to notFound", () => {
    const error = toDbError(knownRequest("P2025"));
    expect(error.code).toBe(ERROR_CODES.NOT_FOUND);
  });

  it("maps P2003 (foreign key) to a validation error", () => {
    const error = toDbError(knownRequest("P2003"));
    expect(error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
  });

  it("maps P2024 (pool timeout) to serviceDisabled", () => {
    const error = toDbError(knownRequest("P2024"));
    expect(error.code).toBe(ERROR_CODES.SERVICE_DISABLED);
  });

  it("maps an unknown Prisma code to internal (never leaking the raw message)", () => {
    const error = toDbError(knownRequest("P9999"));
    expect(error.code).toBe(ERROR_CODES.INTERNAL_ERROR);
    expect(error.isInternal).toBe(true);
  });

  it("maps unexpected values to internal with a generic message", () => {
    const error = toDbError(new Error("super secret connection string postgres://u:p@host"));
    expect(error.code).toBe(ERROR_CODES.INTERNAL_ERROR);
    expect(error.message).not.toMatch(/super secret|postgres:\/\//i);
  });
});

describe("isDbUnavailable", () => {
  it("detects connection-refused style errors", () => {
    expect(isDbUnavailable(new Error("connect ECONNREFUSED 127.0.0.1:5432"))).toBe(true);
    expect(isDbUnavailable(new Error("terminating connection due to timeout"))).toBe(false);
  });

  it("is false for plain values", () => {
    expect(isDbUnavailable(null)).toBe(false);
    expect(isDbUnavailable("boom")).toBe(false);
  });
});