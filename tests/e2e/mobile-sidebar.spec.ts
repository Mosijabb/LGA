import { expect, test } from "@playwright/test";

/**
 * E2E tests for mobile sidebar navigation.
 * Verifies the sidebar collapses to a slide-in drawer on mobile.
 */
test.describe("Mobile sidebar", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test("sidebar opens as slide-in drawer on mobile", async ({ page }) => {
    await page.goto("/dashboard");

    // Hamburger menu should be visible on mobile
    const menuButton = page.getByRole("button", { name: /open navigation/i });
    await expect(menuButton).toBeVisible();

    // Clicking opens the drawer
    await menuButton.click();
    const drawer = page.getByRole("dialog", { name: /navigation/i });
    await expect(drawer).toBeVisible();

    // Close button works
    const closeButton = page.getByRole("button", { name: /close navigation/i });
    await expect(closeButton).toBeVisible();
    await closeButton.click();
    await expect(drawer).not.toBeVisible();
  });

  test("sidebar shows navigation links on mobile", async ({ page }) => {
    await page.goto("/dashboard");
    const menuButton = page.getByRole("button", { name: /open navigation/i });
    await menuButton.click();

    // Scope to the drawer: the page itself also renders quick-action links with
    // the same names, so an unscoped query matches two elements.
    const drawer = page.getByRole("dialog", { name: /navigation/i });
    // Navigation labels match the current app tree in src/features/layout.ts.
    await expect(drawer.getByRole("link", { name: /^overview$/i })).toBeVisible();
    await expect(drawer.getByRole("link", { name: /discover jobs/i })).toBeVisible();
    await expect(drawer.getByRole("link", { name: /settings/i })).toBeVisible();
  });
});
