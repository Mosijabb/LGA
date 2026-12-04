import { describe, expect, it } from "vitest";

import { meetsFitThreshold } from "@/features/applications/threshold";

describe("meetsFitThreshold", () => {
  it("accepts a score exactly at the threshold", () => {
    expect(meetsFitThreshold(60, 60)).toBe(true);
  });

  it("rejects a score just below the threshold", () => {
    expect(meetsFitThreshold(59, 60)).toBe(false);
  });

  it("accepts any score when the threshold is 0", () => {
    expect(meetsFitThreshold(0, 0)).toBe(true);
  });

  it("rejects every score when the threshold is 100 and the score is below it", () => {
    expect(meetsFitThreshold(99, 100)).toBe(false);
    expect(meetsFitThreshold(100, 100)).toBe(true);
  });

  it("refuses a non-finite score instead of treating it as eligible", () => {
    expect(meetsFitThreshold(Number.NaN, 60)).toBe(false);
  });
});
