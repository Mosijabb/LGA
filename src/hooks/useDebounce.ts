import * as React from "react";

/**
 * useDebounce - Debounce a value by a delay in milliseconds.
 *
 * Returns the last value after `delay` ms of no changes. Useful for
 * search inputs, autosave, and other scenarios where you don't want to
 * act on every keystroke.
 *
 * @example
 * ```tsx
 * const debouncedValue = useDebounce(inputValue, 300);
 * ```
 */
export function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = React.useState<T>(value);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
