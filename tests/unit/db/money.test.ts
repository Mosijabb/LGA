import { describe, expect, it } from "vitest";

import { Decimal } from "@prisma/client/runtime/library";

import {
  COST_SCALE,
  estimateCost,
  formatDecimal,
  isNonNeg,
  multiplyRateByTokens,
  parseDecimal,
} from "@/lib/db/money";

describe("parseDecimal", () => {
  it("parses plain decimal strings exactly", () => {
    expect(parseDecimal("0.0000012345")?.toString()).toBe("0.0000012345");
    expect(parseDecimal("12.34")?.toString()).toBe("12.34");
    expect(parseDecimal("-0.5")?.toString()).toBe("-0.5");
  });

  it("returns null for empty/invalid/nullish input", () => {
    expect(parseDecimal(null)).toBeNull();
    expect(parseDecimal(undefined)).toBeNull();
    expect(parseDecimal("")).toBeNull();
    expect(parseDecimal("not-a-number")).toBeNull();
  });

  it("preserves a Decimal instance as-is", () => {
    const d = new Decimal("1.23");
    expect(parseDecimal(d)).toBe(d);
  });
});

describe("multiplyRateByTokens (exact math)", () => {
  it("multiplies a per-token rate by an integer token count exactly", () => {
    // 0.000002 * 1500 = 0.003
    expect(multiplyRateByTokens("0.000002", 1500).toString()).toBe("0.003");
  });

  it("avoids binary floating-point error that a naive float product has", () => {
    // 0.1 * 3 in floats is 0.30000000000000004; exact math must be 0.3.
    expect(multiplyRateByTokens("0.1", 3).toString()).toBe("0.3");
  });

  it("handles zero tokens and rates with many decimals", () => {
    expect(multiplyRateByTokens("0.000002", 0).toString()).toBe("0");
    expect(multiplyRateByTokens("0.000123456789", 7).toString()).toBe(
      new Decimal("0.000123456789").times(7).toString()
    );
  });

  it("throws on a non-integer or negative token count", () => {
    expect(() => multiplyRateByTokens("0.1", 1.5)).toThrow(RangeError);
    expect(() => multiplyRateByTokens("0.1", -1)).toThrow(RangeError);
  });

  it("throws on a malformed price string", () => {
    expect(() => multiplyRateByTokens("1,23", 2)).toThrow(RangeError);
  });
});

describe("estimateCost (three cost states)", () => {
  it("estimates prompt + completion cost exactly", () => {
    const cost = estimateCost({
      promptPricePerToken: "0.000002",
      completionPricePerToken: "0.000006",
      promptTokens: 1000,
      completionTokens: 500,
    });
    // (0.000002*1000) + (0.000006*500) = 0.002 + 0.003 = 0.005
    expect(cost?.toString()).toBe("0.005");
  });

  it("handles a single-sided cost", () => {
    expect(
      estimateCost({ promptPricePerToken: "0.000002", promptTokens: 1000 }).toString()
    ).toBe("0.002");
  });

  it("returns null (UNKNOWN) when no inputs are provided", () => {
    expect(estimateCost({})).toBeNull();
    expect(estimateCost({ promptTokens: 100 })).toBeNull();
  });

  it("returns null when a needed price is missing", () => {
    expect(estimateCost({ promptPricePerToken: "0.000002" })).toBeNull();
  });
});

describe("formatDecimal / isNonNeg / COST_SCALE", () => {
  it("formats with the cost scale by default", () => {
    expect(formatDecimal(new Decimal("0.005"))).toBe("0.0050000000");
    expect(COST_SCALE).toBe(10);
  });

  it("returns null for null/NaN", () => {
    expect(formatDecimal(null)).toBeNull();
    expect(formatDecimal(new Decimal(NaN))).toBeNull();
  });

  it("isNonNeg distinguishes negative/finite/non-negative", () => {
    expect(isNonNeg(parseDecimal("0"))).toBe(true);
    expect(isNonNeg(parseDecimal("1.5"))).toBe(true);
    expect(isNonNeg(parseDecimal("-0.1"))).toBe(false);
    expect(isNonNeg(null)).toBe(false);
  });
});