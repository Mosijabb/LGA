import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { logger, redact } from "@/lib/logger";

describe("logger", () => {
  let logSpy: ReturnType<typeof vi.spyOn>;
  const originalLevel = process.env.LOG_LEVEL;

  beforeEach(() => {
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalLevel === undefined) {
      delete process.env.LOG_LEVEL;
    } else {
      process.env.LOG_LEVEL = originalLevel;
    }
  });

  it("emits a single-line JSON record with a timestamp and level", () => {
    logger.info("hello", { requestId: "abc" });
    expect(logSpy).toHaveBeenCalledTimes(1);
    const record = JSON.parse(logSpy.mock.calls[0]?.[0] as string);
    expect(record).toMatchObject({ level: "info", message: "hello", requestId: "abc" });
    expect(Number.isNaN(Date.parse(record.timestamp))).toBe(false);
  });

  it("routes errors to console.error", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    logger.error("boom");
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });

  it("suppresses debug when LOG_LEVEL=info", () => {
    process.env.LOG_LEVEL = "info";
    logger.debug("hidden");
    expect(logSpy).not.toHaveBeenCalled();
  });

  it("emits debug when LOG_LEVEL=debug", () => {
    process.env.LOG_LEVEL = "debug";
    logger.debug("visible");
    expect(logSpy).toHaveBeenCalledTimes(1);
  });
});

describe("redact", () => {
  it("redacts secret-looking keys", () => {
    expect(redact({ apiKey: "sk-x", name: "ok" })).toEqual({ apiKey: "[redacted]", name: "ok" });
  });
});
