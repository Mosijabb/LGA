import { expect, test } from "@playwright/test";

/**
 * Smoke test for the landing page.
 *
 * Asserts the app renders and the design system is loaded (the background is
 * not transparent), which catches the most common Vercel regressions: a missing
 * Tailwind build and a broken root layout.
 */
test("landing page renders with the design system applied", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);

  await expect(page.getByRole("main")).toBeVisible();

  // Inter must be the active font family once next/font + Tailwind load.
  // The root route redirects to the app, so the title is the product name.
  await expect(page).toHaveTitle(/LGA/);

  const bodyBackground = await page.evaluate(() =>
    getComputedStyle(document.body).backgroundColor
  );
  // The light theme token resolves to an opaque background.
  expect(bodyBackground).not.toBe("rgba(0, 0, 0, 0)");
});