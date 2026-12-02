import * as React from "react";

/**
 * useMediaQuery - Track whether a CSS media query matches.
 *
 * Returns `true` when the query matches, `false` otherwise. Safely handles
 * server-side rendering by returning `false` until mounted.
 *
 * @example
 * ```tsx
 * const isMobile = useMediaQuery("(max-width: 640px)");
 * ```
 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = React.useState(() => {
    if (typeof window === "undefined") {
      return false;
    }
    return window.matchMedia(query).matches;
  });

  React.useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const media = window.matchMedia(query);

    const handler = (event: MediaQueryListEvent) => {
      setMatches(event.matches);
    };

    media.addEventListener("change", handler);
    return () => media.removeEventListener("change", handler);
  }, [query]);

  return matches;
}
