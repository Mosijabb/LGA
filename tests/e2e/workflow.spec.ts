import { expect, test } from "@playwright/test";

/**
 * E2E tests for the multi-step workflow demonstration.
 * Verifies step navigation, form validation, and completion state.
 */
test.describe("Multi-step workflow", () => {
  test("navigates through all four steps and completes", async ({ page }) => {
    await page.goto("/workflow");

    // Should start at step 1
    await expect(page.getByRole("heading", { name: "Personal Info" })).toBeVisible();
    await expect(page.getByText("Step 1 of 4")).toBeVisible();

    // Fill in step 1 and go to step 2
    await page.fill('input[placeholder="John Doe"]', "Test User");
    await page.fill('input[placeholder="you@example.com"]', "test@example.com");
    await page.locator("form button[type=submit]").click();

    await expect(page.getByRole("heading", { name: "Account Details" })).toBeVisible();
    await expect(page.getByText("Step 2 of 4")).toBeVisible();

    // Fill in step 2 and go to step 3
    await page.fill('input[placeholder="@johndoe"]', "testuser");
    await page.fill('input[placeholder="••••••••"]', "password123");
    await page.locator("form button[type=submit]").click();

    await expect(page.getByRole("heading", { name: "Preferences" })).toBeVisible();
    await expect(page.getByText("Step 3 of 4")).toBeVisible();

    // Check notifications and select a timezone, go to step 4
    await page.getByRole("checkbox", { name: /enable notifications/i }).check();
    // Timezone is a Radix select (combobox), not a native <select>.
    await page.getByRole("combobox", { name: /timezone/i }).click();
    await page.getByRole("option", { name: "Eastern Time" }).click();
    await page.locator("form button[type=submit]").click();

    await expect(page.getByRole("heading", { name: "Review" })).toBeVisible();
    await expect(page.getByText("Step 4 of 4")).toBeVisible();

    // Finish the workflow
    await page.getByRole("button", { name: /finish/i }).click();

    // Should show completion state
    await expect(page.getByRole("heading", { name: "Workflow Complete" })).toBeVisible();
  });

  test("form validation prevents advancing with empty required fields", async ({ page }) => {
    await page.goto("/workflow");

    // Try to advance without filling anything
    await page.locator("form button[type=submit]").click();

    // Should still be on step 1
    await expect(page.getByRole("heading", { name: "Personal Info" })).toBeVisible();
    await expect(page.getByText("Step 1 of 4")).toBeVisible();
  });

  test("previous button navigates back", async ({ page }) => {
    await page.goto("/workflow");

    // Advance to step 2
    await page.fill('input[placeholder="John Doe"]', "Test User");
    await page.fill('input[placeholder="you@example.com"]', "test@example.com");
    await page.locator("form button[type=submit]").click();

    await expect(page.getByRole("heading", { name: "Account Details" })).toBeVisible();

    // Go back to step 1
    await page.getByRole("button", { name: /previous/i }).click();
    await expect(page.getByRole("heading", { name: "Personal Info" })).toBeVisible();
    await expect(page.getByText("Step 1 of 4")).toBeVisible();
  });
});
