import { expect, test } from "@playwright/test";

import { openApp } from "./helpers";

/**
 * E2E tests for theme persistence.
 * Verifies light/dark/system theme switching persists across page loads.
 */
test.describe("Theme persistence", () => {
  test("theme toggle switches between light and dark", async ({ page }) => {
    await openApp(page, "/");

    // Initial state should be light (or system)
    const html = page.locator("html");
    await expect(html).not.toHaveAttribute("data-theme", "dark");

    // Open theme dropdown
    const themeButton = page.getByRole("button", { name: /theme \(currently/i });
    await themeButton.click();

    // Select dark theme
    await page.getByRole("menuitem", { name: /dark/i }).click();

    // Dark theme should be applied
    await expect(html).toHaveAttribute("data-theme", "dark");

    // Reload and verify persistence
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "dark");
  });

  test("light theme can be selected", async ({ page }) => {
    await openApp(page, "/");

    const themeButton = page.getByRole("button", { name: /theme \(currently/i });
    await themeButton.click();
    await page.getByRole("menuitem", { name: /light/i }).click();

    const html = page.locator("html");
    await expect(html).toHaveAttribute("data-theme", "light");

    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "light");
  });
});
