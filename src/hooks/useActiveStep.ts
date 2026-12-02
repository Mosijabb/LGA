import * as React from "react";

/**
 * useActiveStep - Track the active step in a multi-step workflow.
 *
 * Supports section references for scrolling/focusing, and respects
 * prefers-reduced-motion.
 *
 * @param steps - Array of step identifiers.
 * @param options - Optional configuration.
 * @param options.initialStep - The step to start on (default: first step).
 * @param options.focusSection - Whether to focus the active section element.
 * @param options.scrollToSection - Whether to scroll the active section into view.
 *
 * @example
 * ```tsx
 * const { activeStep, goToNext, goToPrevious, setStep, isFirst, isLast } =
 *   useActiveStep(["step1", "step2", "step3", "step4"], {
 *     focusSection: true,
 *     scrollToSection: true,
 *   });
 * ```
 */
export interface UseActiveStepOptions {
  initialStep?: number;
  focusSection?: boolean;
  scrollToSection?: boolean;
}

export interface UseActiveStepReturn {
  activeStep: number;
  activeStepId: string;
  isFirst: boolean;
  isLast: boolean;
  goToNext: () => void;
  goToPrevious: () => void;
  setStep: (index: number) => void;
  canGoNext: boolean;
  canGoPrevious: boolean;
}

export function useActiveStep(
  steps: string[],
  options: UseActiveStepOptions = {}
): UseActiveStepReturn {
  const { initialStep = 0, focusSection = false, scrollToSection = false } = options;
  const [stepIndex, setStepIndex] = React.useState(initialStep);

  const prefersReducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const activeStepId = steps[stepIndex] ?? "";
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;
  const canGoNext = stepIndex < steps.length - 1;
  const canGoPrevious = stepIndex > 0;

  const goToNext = React.useCallback(() => {
    if (canGoNext) {
      setStepIndex((prev) => prev + 1);
    }
  }, [canGoNext]);

  const goToPrevious = React.useCallback(() => {
    if (canGoPrevious) {
      setStepIndex((prev) => prev - 1);
    }
  }, [canGoPrevious]);

  const setStep = React.useCallback(
    (index: number) => {
      const next = Math.max(0, Math.min(index, steps.length - 1));
      setStepIndex(next);
    },
    [steps.length]
  );

  // Scroll or focus the active section when the step changes.
  React.useEffect(() => {
    if (prefersReducedMotion) {
      return;
    }

    const element = document.getElementById(`step-${activeStepId}`);
    if (!element) {
      return;
    }

    if (focusSection) {
      element.focus();
    }

    if (scrollToSection && !prefersReducedMotion) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [activeStepId, focusSection, scrollToSection, prefersReducedMotion]);

  return {
    activeStep: stepIndex,
    activeStepId,
    isFirst,
    isLast,
    goToNext,
    goToPrevious,
    setStep,
    canGoNext,
    canGoPrevious,
  };
}
