// @vitest-environment jsdom
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";

import { useDebounce } from "@/hooks/useDebounce";

describe("useDebounce", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns the initial value immediately", () => {
    const { result } = renderHook(() => useDebounce("hello", 300));
    expect(result.current).toBe("hello");
  });

  it("updates to the new value after the delay", () => {
    const { result, rerender } = renderHook(
      ({ value }) => useDebounce(value, 300),
      { initialProps: { value: "initial" } }
    );
    expect(result.current).toBe("initial");

    rerender({ value: "changed" });
    expect(result.current).toBe("initial"); // not yet debounced

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(result.current).toBe("changed");
  });

  it("resets the timer when the value changes before the delay elapses", () => {
    const { result, rerender } = renderHook(
      ({ value }) => useDebounce(value, 300),
      { initialProps: { value: "first" } }
    );
    expect(result.current).toBe("first");

    rerender({ value: "second" });
    expect(result.current).toBe("first");

    act(() => {
      vi.advanceTimersByTime(100);
    });
    rerender({ value: "third" });
    expect(result.current).toBe("first"); // timer reset

    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(result.current).toBe("first"); // still waiting on second reset

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe("third"); // finally updated
  });
});
