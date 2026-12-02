// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";

const setTheme = vi.fn();

vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: "system", setTheme }),
}));

import { ThemeToggle } from "@/components/ui/theme-toggle";

describe("ThemeToggle", () => {
  it("renders a hydration-safe trigger with an accessible label", () => {
    render(<ThemeToggle />);
    const trigger = screen.getByRole("button", { name: /theme \(currently/i });
    expect(trigger).toBeInTheDocument();
  });

  it("lists all three theme options in the menu", async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);
    await user.click(screen.getByRole("button", { name: /theme \(currently/i }));

    expect(await screen.findByRole("menuitem", { name: /light/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /dark/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /system/i })).toBeInTheDocument();
  });

  it("calls setTheme when an option is selected", async () => {
    setTheme.mockClear();
    const user = userEvent.setup();
    render(<ThemeToggle />);
    await user.click(screen.getByRole("button", { name: /theme \(currently/i }));

    await user.click(screen.getByRole("menuitem", { name: /light/i }));
    expect(setTheme).toHaveBeenCalledWith("light");
  });
});