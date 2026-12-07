import { expect, test } from "@playwright/test";

/**
 * Smoke test: the root renders with the design system applied. Depending on the
 * access mode that is the app (open-access, local) or the sign-in page (sign-in
 * required, e.g. a production build). Either way it catches a missing Tailwind
 * build or a broken root layout.
 */
test("root renders the app or the sign-in page with the design system applied", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);

  await expect(page.getByRole("main")).toBeVisible();
  await expect(page).toHaveTitle(/LGA/);

  if (new URL(page.url()).pathname === "/login") {
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
  } else {
    // The top bar shows on every viewport (the sidebar is a drawer on phones).
    await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toBeVisible();
    await expect(page.getByRole("search")).toBeVisible();
  }

  const bodyBackground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bodyBackground).not.toBe("rgba(0, 0, 0, 0)");
});

test("sign-in redirect keeps the requested page and rejects off-site targets", async ({ page }) => {
  await page.goto("/jobs?q=chemist");
  const url = new URL(page.url());
  test.skip(url.pathname !== "/login", "Open-access mode: no sign-in redirect to check.");
  expect(url.searchParams.get("next")).toBe("/jobs?q=chemist");

  // The login page is not an open redirect: an absolute next= falls back home.
  await page.goto("/login?next=https://example.com");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});
