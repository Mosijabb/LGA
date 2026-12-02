// @vitest-environment jsdom
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";

import { useMediaQuery } from "@/hooks/useMediaQuery";

describe("useMediaQuery", () => {
  beforeEach(() => {
    // jsdom does not implement matchMedia; mock it.
    vi.stubGlobal("matchMedia", vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns false when the query does not match", () => {
    const { result } = renderHook(() => useMediaQuery("(min-width: 1000px)"));
    expect(result.current).toBe(false);
  });

  it("returns true when the query matches", () => {
    const mockMatchMedia = vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    vi.stubGlobal("matchMedia", mockMatchMedia);

    const { result } = renderHook(() => useMediaQuery("(min-width: 1000px)"));
    expect(result.current).toBe(true);
  });
});
