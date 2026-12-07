import { expect, test } from "@playwright/test";

import { openApp } from "./helpers";

/** The sidebar becomes a slide-in drawer on phones. */
test.describe("Mobile sidebar", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test("opens and closes as a drawer", async ({ page }) => {
    await openApp(page, "/");

    const menuButton = page.getByRole("button", { name: /open navigation/i });
    await expect(menuButton).toBeVisible();
    await menuButton.click();

    const drawer = page.getByRole("dialog", { name: /navigation/i });
    await expect(drawer).toBeVisible();

    await page.getByRole("button", { name: /close navigation/i }).click();
    await expect(drawer).not.toBeVisible();
  });

  test("lists the main pages and navigates", async ({ page }) => {
    await openApp(page, "/");
    await page.getByRole("button", { name: /open navigation/i }).click();

    const drawer = page.getByRole("dialog", { name: /navigation/i });
    for (const name of ["Home", "Discover", "Jobs", "Applications", "Pipeline", "Activity", "Reports", "CV and Profile", "Settings"]) {
      await expect(drawer.getByRole("link", { name, exact: true })).toBeVisible();
    }

    await drawer.getByRole("link", { name: "Jobs", exact: true }).click();
    await expect(page).toHaveURL(/\/jobs$/);
    await expect(drawer).not.toBeVisible();
  });
});
