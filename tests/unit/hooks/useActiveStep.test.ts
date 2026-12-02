// @vitest-environment jsdom
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";

import { useActiveStep } from "@/hooks/useActiveStep";

describe("useActiveStep", () => {
  const steps = ["step1", "step2", "step3", "step4"];

  beforeEach(() => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("starts at the initial step", () => {
    const { result } = renderHook(() => useActiveStep(steps, { initialStep: 0 }));
    expect(result.current.activeStep).toBe(0);
    expect(result.current.activeStepId).toBe("step1");
    expect(result.current.isFirst).toBe(true);
    expect(result.current.isLast).toBe(false);
  });

  it("starts at a custom initial step", () => {
    const { result } = renderHook(() => useActiveStep(steps, { initialStep: 2 }));
    expect(result.current.activeStep).toBe(2);
    expect(result.current.activeStepId).toBe("step3");
    expect(result.current.isFirst).toBe(false);
    expect(result.current.isLast).toBe(false);
  });

  it("goes to next and previous steps", () => {
    const { result } = renderHook(() => useActiveStep(steps));

    expect(result.current.canGoNext).toBe(true);
    expect(result.current.canGoPrevious).toBe(false);

    act(() => {
      result.current.goToNext();
    });
    expect(result.current.activeStep).toBe(1);
    expect(result.current.activeStepId).toBe("step2");
    expect(result.current.canGoNext).toBe(true);
    expect(result.current.canGoPrevious).toBe(true);

    act(() => {
      result.current.goToNext();
      result.current.goToNext();
    });
    expect(result.current.activeStep).toBe(3);
    expect(result.current.isLast).toBe(true);
    expect(result.current.canGoNext).toBe(false);

    act(() => {
      result.current.goToPrevious();
    });
    expect(result.current.activeStep).toBe(2);

    act(() => {
      result.current.setStep(0);
    });
    expect(result.current.activeStep).toBe(0);
    expect(result.current.isFirst).toBe(true);
    expect(result.current.canGoPrevious).toBe(false);
  });

  it("clamps setStep to valid range", () => {
    const { result } = renderHook(() => useActiveStep(steps));

    act(() => {
      result.current.setStep(-1);
    });
    expect(result.current.activeStep).toBe(0);

    act(() => {
      result.current.setStep(100);
    });
    expect(result.current.activeStep).toBe(3);
  });
});
