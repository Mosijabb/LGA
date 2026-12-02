// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";

import { isItemActive, Sidebar } from "@/components/layout/sidebar";

const groups = [
  {
    label: "Workspace",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: undefined },
      { label: "Settings", href: "/settings" },
    ],
  },
  {
    label: "Other",
    items: [{ label: "Docs", href: "/docs", disabled: true }],
  },
];

describe("Sidebar", () => {
  it("renders every group label and item label", () => {
    render(<Sidebar groups={groups} />);
    expect(screen.getByRole("navigation", { name: "Main navigation" })).toBeInTheDocument();
    expect(screen.getByText("Workspace")).toBeInTheDocument();
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.getByText("Other")).toBeInTheDocument();
  });

  it("marks the current route as aria-current=page", () => {
    render(<Sidebar groups={groups} currentPath="/settings/profile" />);
    const settings = screen.getByRole("link", { name: "Settings" });
    expect(settings).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current");
  });

  it("does not mark an unrelated route as active", () => {
    render(<Sidebar groups={groups} currentPath="/about" />);
    expect(screen.getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Settings" })).not.toHaveAttribute("aria-current");
  });

  it("renders disabled items without a link", () => {
    render(<Sidebar groups={groups} />);
    expect(screen.getByText("Docs").closest("a")).not.toBeInTheDocument();
  });

  it("calls onNavigate when an item is clicked", async () => {
    const onNavigate = vi.fn();
    const user = userEvent.setup();
    render(<Sidebar groups={groups} onNavigate={onNavigate} />);

    await user.click(screen.getByRole("link", { name: "Dashboard" }));
    expect(onNavigate).toHaveBeenCalledWith("/dashboard");
  });

  it("renders a badge when provided", () => {
    render(
      <Sidebar
        groups={[{ label: "G", items: [{ label: "Inbox", href: "/inbox", badge: 3 }] }]}
      />
    );
    expect(screen.getByText("3")).toBeInTheDocument();
  });
});

describe("isItemActive", () => {
  it("matches an exact path", () => {
    expect(isItemActive("/dashboard", "/dashboard")).toBe(true);
  });

  it("matches a nested path under an item href", () => {
    expect(isItemActive("/settings", "/settings/profile")).toBe(true);
  });

  it("treats the root as an exact match only", () => {
    expect(isItemActive("/", "/dashboard")).toBe(false);
    expect(isItemActive("/", "/")).toBe(true);
  });

  it("is false without a current path", () => {
    expect(isItemActive("/dashboard", undefined)).toBe(false);
  });
});
