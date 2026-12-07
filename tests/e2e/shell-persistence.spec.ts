import { expect, test } from "@playwright/test";

import { openApp } from "./helpers";

/**
 * The shell (sidebar + top bar) lives in the `(app)` route-group layout, so a
 * client-side navigation keeps the same DOM nodes and only swaps the page.
 * Needs the signed-in app (open-access mode, or E2E_EMAIL / E2E_PASSWORD).
 */
test("the app shell stays mounted across client-side navigation", async ({ page }) => {
  await openApp(page, "/");

  // Tag the live top bar; a remounted shell would be a new, untagged node.
  const topBar = page.locator("header").first();
  await expect(topBar).toBeVisible();
  await topBar.evaluate((el) => el.setAttribute("data-e2e-shell", "original"));

  // The global search navigates on every viewport (the sidebar is a drawer on phones).
  const search = page.getByRole("searchbox", { name: "Search jobs" });
  await search.fill("chemist");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/jobs\?q=chemist$/);

  await expect(page.locator('header[data-e2e-shell="original"]')).toHaveCount(1);
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("Jobs");
});

test("/login renders outside the app shell", async ({ page }) => {
  await page.goto("/login");
  // Open-access mode sends /login back to the app: nothing to check there.
  test.skip(new URL(page.url()).pathname !== "/login", "Open-access mode: /login redirects to the app.");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /open navigation/i })).toHaveCount(0);
});
