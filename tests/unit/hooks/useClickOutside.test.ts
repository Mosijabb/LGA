// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { renderHook, act } from "@testing-library/react";

import { useClickOutside } from "@/hooks/useClickOutside";

describe("useClickOutside", () => {
  it("calls the callback when clicking outside the element", () => {
    const container = document.createElement("div");
    const inner = document.createElement("div");
    container.appendChild(inner);
    document.body.appendChild(container);

    const ref = { current: inner } as unknown as { current: HTMLElement | null };
    let called = false;

    renderHook(() => {
      useClickOutside(ref, () => {
        called = true;
      });
    });

    act(() => {
      const outsideClick = new MouseEvent("mousedown", { bubbles: true });
      document.body.dispatchEvent(outsideClick);
    });

    expect(called).toBe(true);

    document.body.removeChild(container);
  });

  it("does not call the callback when clicking inside the element", () => {
    const container = document.createElement("div");
    const inner = document.createElement("div");
    container.appendChild(inner);
    document.body.appendChild(container);

    const ref = { current: inner } as unknown as { current: HTMLElement | null };
    let called = false;

    renderHook(() => {
      useClickOutside(ref, () => {
        called = true;
      });
    });

    act(() => {
      const insideClick = new MouseEvent("mousedown", { bubbles: true });
      inner.dispatchEvent(insideClick);
    });

    expect(called).toBe(false);

    document.body.removeChild(container);
  });
});
