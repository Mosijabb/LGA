"use client";

import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

/**
 * `useHydrated` returns `false` during the server render and the first client
 * render, then `true` once mounted.
 *
 * Implemented with `useSyncExternalStore` so it does not trigger the
 * "setState synchronously in an effect" lint rule and does not cause a
 * cascading render. The server snapshot and the initial client snapshot are
 * deliberately identical, which keeps hydration stable.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true, // client snapshot
    () => false // server snapshot
  );
}
