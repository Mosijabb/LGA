/**
 * Global test setup.
 *
 * Runs for every test file. DOM matchers and `cleanup` are only registered
 * when the file opted into `jsdom`, so Node-only unit tests stay clean.
 */
import { afterEach } from "vitest";

if (typeof document !== "undefined") {
  const { cleanup } = await import("@testing-library/react");

  // Radix primitives (Select, Popper, ...) measure their triggers and require a
  // `ResizeObserver`, which jsdom does not implement. Provide a minimal stub so
  // component tests that open a Select/menu don't fail on a missing API.
  if (!globalThis.ResizeObserver) {
    class ResizeObserverStub {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    // @ts-expect-error - jsdom lacks this constructor; tests stub it.
    globalThis.ResizeObserver = ResizeObserverStub;
  }

  afterEach(() => {
    cleanup();
  });
}