import { test, type Page } from "@playwright/test";

/**
 * Open an app page. In open-access mode (local dev) pages load directly. When
 * sign-in is required (production builds, as in CI) the proxy sends the browser
 * to /login: sign in with E2E_EMAIL / E2E_PASSWORD if given, otherwise skip the
 * test, since it needs the signed-in app shell (and a database).
 */
export async function openApp(page: Page, path = "/"): Promise<void> {
  await page.goto(path);
  if (!new URL(page.url()).pathname.startsWith("/login")) return;

  const email = process.env.E2E_EMAIL;
  const password = process.env.E2E_PASSWORD;
  test.skip(!email || !password, "Sign-in required: set E2E_EMAIL and E2E_PASSWORD to run app-shell tests.");

  await page.getByLabel("Email", { exact: true }).fill(email!);
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}
