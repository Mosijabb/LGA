import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright configuration.
 *
 * In CI a production preview is served and pointed at by Playwright. Locally
 * it starts `next dev` on `E2E_PORT` (default 3100). Set `E2E_BASE_URL` to run
 * the suite against an already-running instance.
 *
 * The suite only covers pages reachable without an AI key; the AI Playground
 * has its own disabled-state check (see tests/e2e/ai-playground.spec.ts).
 */
const PORT = Number(process.env.E2E_PORT ?? 3000);
const BASE_URL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-chrome", use: { ...devices["Pixel 7"] } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        // In CI we serve the production build (more representative than dev, and
        // it exercises the real headers/runtime path). Locally this falls back
        // to the dev server via the `E2E_USE_DEV` escape hatch.
        command: process.env.CI ? "npm run start" : "npm run dev",
        url: BASE_URL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        env: process.env.CI
          ? { PORT: String(PORT), HOSTNAME: "127.0.0.1" }
          : undefined,
      },
});