import { expect, test } from "@playwright/test";

/**
 * E2E tests for AI Playground disabled state.
 * Verifies the playground shows a setup message when OpenRouter is not configured.
 */
test.describe("AI Playground disabled state", () => {
  test("shows setup message when OpenRouter is not configured", async ({ page }) => {
    await page.goto("/playground");

    // Should show the configuration message, not the chat UI
    await expect(page.getByText(/openrouter not configured/i)).toBeVisible();
    await expect(page.getByText(/\.env/i)).toBeVisible();
    // Multiple elements mention the key (the snippet block and the warning
    // below); scope to any of them to avoid a strict-mode violation.
    await expect(page.getByText(/OPENROUTER_API_KEY/i).first()).toBeVisible();

    // The disabled state intentionally shows no chat UI or send control.
    const sendButton = page.getByRole("button", { name: /send/i });
    await expect(sendButton).toHaveCount(0);
  });

  test("navigation to playground works without AI key", async ({ page }) => {
    const response = await page.goto("/playground");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("main")).toBeVisible();
  });
});
