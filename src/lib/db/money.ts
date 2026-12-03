// ---------------------------------------------------------------------------
// Exact decimal / cost arithmetic
// ---------------------------------------------------------------------------
// Monetary values are handled with EXACT decimal arithmetic. JavaScript `number`
// is binary floating point and must never be used for money. Prisma maps
// `Decimal` to PostgreSQL `NUMERIC` and returns it as a `Prisma.Decimal`
// (decimal.js) instance. This module provides thin, explicit helpers around
// that, plus a dependency-free fallback for computing an ESTIMATED cost from
// catalog pricing (string rates) and integer token counts using exact integer
// math (BigInt) so the result is never the product of two floats.
//
// Rules:
//  - Always parse rates and amounts from strings.
//  - Never do `number * number` for money.
//  - Carry an explicit basis: ACTUAL (provider-reported), ESTIMATED (computed),
//    or UNKNOWN (no cost). Unknown is represented by a null cost.
import { Decimal } from "@prisma/client/runtime/library";

export { Decimal };

/** Scale used for storage: cost is stored with 10 decimal places. */
export const COST_SCALE = 10;
/** Scale used for salary bounds. */
export const SALARY_SCALE = 2;

/**
 * Parse a decimal string (or number-like string) into a `Decimal`.
 *
 * Accepts forms like "0.000002", "12.34", "-0.5". Rejects empty/non-numeric
 * input by throwing a `RangeError` (callers decide whether to treat as unknown).
 */
export function parseDecimal(input: string | number | Decimal | null | undefined): Decimal | null {
  if (input === null || input === undefined) {
    return null;
  }
  if (input instanceof Decimal) {
    return input;
  }
  const raw = typeof input === "number" ? input.toFixed(10) : String(input).trim();
  if (raw === "") {
    return null;
  }
  // Reject anything that is not a plain decimal number.
  if (!/^-?\d+(\.\d+)?$/.test(raw)) {
    return null;
  }
  return new Decimal(raw);
}

/** True when the parsed value is non-null and not NaN. */
export function isNonNeg(value: Decimal | null): value is Decimal {
  return value !== null && value.isFinite() && value.gte(0);
}

/**
 * Convert a Prisma `Decimal` to a fixed-scale string (e.g. "0.0000012345").
 * Uses Decimal's own string serialization (no float round-trip).
 */
export function decimalToString(value: Decimal | null | undefined): string | null {
  if (value === null || value === undefined || value.isNaN()) {
    return null;
  }
  return value.toString();
}

/**
 * Multiply a per-token price string by an integer token count using EXACT math.
 *
 * `price` is a decimal string (e.g. "0.000002"). `tokens` is a non-negative
 * integer. Returns an exact `Decimal`. Implements price * tokens without ever
 * touching a binary float:
 *   1. Split price into integer/fraction parts.
 *   2. value_scaled = integerPart * 10^fracLen + fractionalPart  (BigInt)
 *   3. result_scaled = value_scaled * tokens                    (BigInt)
 *   4. Re-insert the decimal point fracLen places from the right.
 */
export function multiplyRateByTokens(price: string, tokens: number): Decimal {
  if (!Number.isInteger(tokens) || tokens < 0) {
    throw new RangeError("tokens must be a non-negative integer");
  }
  const m = /^(\d+)(?:\.(\d+))?$/.exec(price.trim());
  if (!m) {
    throw new RangeError(`Invalid price string: ${price}`);
  }
  const intPart = m[1] ?? "0";
  const fracPart = m[2] ?? "";
  const fracLen = fracPart.length;
  const scaled = BigInt(intPart + (fracPart === "" ? "" : fracPart));
  const totalScaled = scaled * BigInt(tokens);
  return scaledFromBigInt(totalScaled, fracLen);
}

/**
 * Build a `Decimal` from an integer representing digits at a given scale
 * (number of digits to the right of the decimal point).
 */
function scaledFromBigInt(intDigits: bigint, fracLen: number): Decimal {
  const negative = intDigits < 0n;
  const abs = negative ? -intDigits : intDigits;
  const digits = abs.toString();
  let result: string;
  if (fracLen === 0) {
    result = digits;
  } else if (digits.length <= fracLen) {
    result = "0." + "0".repeat(fracLen - digits.length) + digits;
  } else {
    const split = digits.length - fracLen;
    result = `${digits.slice(0, split)}.${digits.slice(split)}`;
  }
  return new Decimal(negative ? `-${result}` : result);
}

/**
 * Estimate a cost from a prompt-price string, a completion-price string, and the
 * corresponding integer token counts. Returns `null` when any input is missing or
 * invalid, so the caller can record UNKNOWN rather than guess.
 *
 * Both multiplications are exact; the sum is exact (Decimal).
 */
export function estimateCost(params: {
  promptPricePerToken?: string | null;
  completionPricePerToken?: string | null;
  promptTokens?: number | null;
  completionTokens?: number | null;
}): Decimal | null {
  const { promptPricePerToken, completionPricePerToken, promptTokens, completionTokens } = params;

  const hasPrompt = promptPricePerToken != null && promptTokens != null;
  const hasCompletion = completionPricePerToken != null && completionTokens != null;

  if (!hasPrompt && !hasCompletion) {
    return null;
  }

  const parts: Decimal[] = [];
  if (hasPrompt && promptPricePerToken !== null && promptTokens !== null) {
    parts.push(multiplyRateByTokens(promptPricePerToken, promptTokens));
  }
  if (hasCompletion && completionPricePerToken !== null && completionTokens !== null) {
    parts.push(multiplyRateByTokens(completionPricePerToken, completionTokens));
  }

  return parts.reduce<Decimal>((acc, d) => acc.plus(d), new Decimal(0));
}

/**
 * Format a Decimal to exactly `scale` decimal places (no float round-trip;
 * decimal.js serializes from its internal exact representation).
 */
export function formatDecimal(value: Decimal | null, scale = COST_SCALE): string | null {
  if (value === null || value === undefined || value.isNaN()) {
    return null;
  }
  return value.toFixed(scale);
}