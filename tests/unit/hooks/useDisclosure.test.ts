// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { renderHook, act } from "@testing-library/react";

import { useDisclosure } from "@/hooks/useDisclosure";

describe("useDisclosure", () => {
  it("defaults to closed", () => {
    const { result } = renderHook(() => useDisclosure());
    expect(result.current.open).toBe(false);
    expect(typeof result.current.onOpen).toBe("function");
    expect(typeof result.current.onClose).toBe("function");
    expect(typeof result.current.onToggle).toBe("function");
  });

  it("starts open when defaultOpen is true", () => {
    const { result } = renderHook(() => useDisclosure(true));
    expect(result.current.open).toBe(true);
  });

  it("opens and closes correctly", () => {
    const { result } = renderHook(() => useDisclosure(false));
    expect(result.current.open).toBe(false);

    act(() => {
      result.current.onOpen();
    });
    expect(result.current.open).toBe(true);

    act(() => {
      result.current.onClose();
    });
    expect(result.current.open).toBe(false);

    act(() => {
      result.current.onToggle();
    });
    expect(result.current.open).toBe(true);
  });
});
