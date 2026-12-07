// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";

import { Button } from "@/components/ui/button";

describe("Button", () => {
  it("renders with the default primary variant and type=button", () => {
    render(<Button>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toBeInTheDocument();
    expect(button).toHaveAttribute("type", "button");
    expect(button.className).toContain("bg-primary");
    expect(button.className).toContain("text-primary-foreground");
  });

  it("applies the requested variant and size", () => {
    render(<Button variant="danger" size="lg">Delete</Button>);
    const button = screen.getByRole("button", { name: "Delete" });
    // Reference `.btn.danger`: destructive text on a transparent button.
    expect(button.className).toContain("text-destructive");
    expect(button.className).toContain("bg-transparent");
    expect(button.className).toContain("h-11");
    expect(button.className).toContain("px-6");
  });

  it("keeps the neutral default variant", () => {
    render(<Button>Plain</Button>);
    expect(screen.getByRole("button", { name: "Plain" }).className).toContain("bg-primary");
  });

  it("renders an anchor when asChild is used", () => {
    render(
      <Button asChild>
        <a href="/dashboard">Go</a>
      </Button>
    );
    expect(screen.getByRole("link", { name: "Go" })).toHaveAttribute("href", "/dashboard");
  });

  it("disables the button while loading and shows a spinner", () => {
    render(<Button loading loadingText="Saving…">Submit</Button>);
    const button = screen.getByRole("button", { name: /saving/i });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
  });

  it("disables the button when the disabled prop is set", () => {
    render(<Button disabled>Read only</Button>);
    expect(screen.getByRole("button", { name: "Read only" })).toBeDisabled();
  });

  it("propagates click handlers", async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(<Button onClick={onClick}>Click me</Button>);
    await user.click(screen.getByRole("button", { name: "Click me" }));
    expect(onClick).toHaveBeenCalledOnce();
  });
});