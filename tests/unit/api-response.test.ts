import { describe, expect, it, vi } from "vitest";

import { errorPayload, fail, handleRouteError, ok } from "@/lib/api/response";
import { appErrors } from "@/lib/errors/app-error";
import { ERROR_CODES } from "@/lib/errors/error-codes";
import { parseWithSchema } from "@/lib/validation";
import { z } from "zod";

describe("ok", () => {
  it("wraps data in the success shape", async () => {
    const res = await ok({ id: 1 });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, data: { id: 1 } });
  });
});

describe("fail", () => {
  it("uses the error's code and status", async () => {
    const res = await fail(appErrors.notFound());
    const body = await res.json();
    expect(res.status).toBe(404);
    expect(body).toEqual({
      success: false,
      error: { code: ERROR_CODES.NOT_FOUND, message: "We couldn't find that." },
    });
  });

  it("never leaks provider or internal messages", async () => {
    const res = await fail(new Error("OPENROUTER_KEY=sk-live-123; stack at /secret/path"));
    const body = await res.json();
    expect(res.status).toBe(500);
    expect(body.success).toBe(false);
    const raw = JSON.stringify(body);
    expect(raw).not.toContain("sk-live-123");
    expect(raw).not.toContain("/secret/path");
    expect(raw).not.toContain("OPENROUTER_KEY");
  });

  it("exposes the canonical generic message for internal errors", async () => {
    const res = await fail(appErrors.internal(new Error("real reason")));
    const body = await res.json();
    expect(body.error.message).toBe("Something went wrong. Please try again.");
  });
});

describe("fail (single implementation, re-exported by handlers)", () => {
  it("is the same function in @/lib/api/handlers", async () => {
    const handlers = await import("@/lib/api/handlers");
    expect(handlers.fail).toBe(fail);
  });

  it("hides the message of an internal AppError even when a custom message was set", async () => {
    const { AppError } = await import("@/lib/errors/app-error");
    const res = fail(new AppError({ code: ERROR_CODES.INTERNAL_ERROR, message: "relation \"User\" does not exist" }));
    const body = await res.json();
    expect(body.error.message).toBe("Something went wrong. Please try again.");
    expect(JSON.stringify(body)).not.toContain("relation");
  });

  it("accepts a numeric status override and a ResponseInit", async () => {
    expect(fail(appErrors.validation("bad"), 422).status).toBe(422);
    const res = fail(appErrors.rateLimit(), { headers: { "X-Request-Id": "r1" } });
    expect(res.status).toBe(429);
    expect(res.headers.get("X-Request-Id")).toBe("r1");
  });
});

describe("errorPayload", () => {
  it("returns the body for a normal error", () => {
    expect(errorPayload(appErrors.rateLimit())).toEqual({
      code: ERROR_CODES.RATE_LIMIT_EXCEEDED,
      message: "Too many requests. Please wait a moment and try again.",
    });
  });

  it("forces the generic internal body for a thrown error", () => {
    const body = errorPayload(new Error("secret"));
    expect(body).toEqual({
      code: ERROR_CODES.INTERNAL_ERROR,
      message: "Something went wrong. Please try again.",
    });
  });
});

describe("handleRouteError", () => {
  it("logs the route context and returns a failure response", async () => {
    const log = vi.fn();
    const res = await handleRouteError(appErrors.validation("bad"), { route: "/api/x" }, log);

    expect(log).toHaveBeenCalledOnce();
    const logged = log.mock.calls[0]?.[0] as { route: string; error: { code: string } };
    expect(logged.route).toBe("/api/x");
    expect(logged.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);

    const body = await res.json();
    expect(res.status).toBe(400);
    expect(body).toEqual({
      success: false,
      error: { code: ERROR_CODES.VALIDATION_ERROR, message: "bad" },
    });
  });

  it("never throws, even if the logger throws", async () => {
    const res = await handleRouteError(
      new Error("x"),
      { route: "/api/x" },
      () => {
        throw new Error("logger exploded");
      }
    );
    expect(res.status).toBe(500);
  });
});

describe("parseWithSchema", () => {
  const schema = z.object({ name: z.string().min(1) });

  it("returns the parsed value on success", () => {
    expect(parseWithSchema(schema, { name: "ada" })).toEqual({ name: "ada" });
  });

  it("throws an AppError on validation failure", () => {
    expect(() => parseWithSchema(schema, { name: "" })).toThrow(
      /Please check your input and try again/
    );
  });

  it("surfaces a message for non-object input", () => {
    expect(() => parseWithSchema(schema, "nope")).toThrow(/check your input/);
  });
});
