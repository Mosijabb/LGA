import * as React from "react";

/**
 * useClickOutside - Invoke a callback when a click occurs outside a ref.
 *
 * Useful for closing dropdowns, menus, and popovers when the user clicks
 * elsewhere on the page.
 *
 * @example
 * ```tsx
 * const ref = useRef<HTMLDivElement>(null);
 * useClickOutside(ref, () => setOpen(false));
 * <div ref={ref}>...</div>
 * ```
 */
export function useClickOutside(
  elementRef: React.RefObject<HTMLElement | null>,
  onClickOutside: () => void
) {
  React.useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (elementRef.current && !elementRef.current.contains(event.target as Node)) {
        onClickOutside();
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [elementRef, onClickOutside]);
}
