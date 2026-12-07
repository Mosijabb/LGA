import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { openApp } from "./helpers";

/**
 * Automated accessibility checks (axe-core) for the main pages in light and
 * dark mode. The suite fails on violations with impact "serious" or
 * "critical" (WCAG 2.1 A/AA rules); minor/moderate findings are printed so
 * they stay visible without blocking.
 *
 * Signed-in pages need E2E_EMAIL/E2E_PASSWORD when sign-in is required (see
 * helpers.ts); the sign-in page is always checked.
 */
const APP_PAGES = [
  "/",
  "/discover",
  "/jobs",
  "/applications",
  "/pipeline",
  "/activity",
  "/reports",
  "/cv",
  "/settings/preferences",
  "/settings/sources",
];

const THEMES = ["light", "dark"] as const;

async function useTheme(page: Page, theme: (typeof THEMES)[number]) {
  await page.emulateMedia({ colorScheme: theme });
  // next-themes reads its choice from localStorage before hydration.
  await page.addInitScript((value) => {
    window.localStorage.setItem("theme", value);
  }, theme);
}

async function expectNoSeriousViolations(page: Page, label: string) {
  // Let client data loads settle so the scan sees the real page, not a skeleton.
  // (Bounded: pages that poll never reach "networkidle".)
  await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => undefined);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  const blocking = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  const minor = results.violations.filter((v) => !blocking.includes(v));
  if (minor.length > 0) {
    console.log(`[axe] ${label}: non-blocking`, minor.map((v) => `${v.id} (${v.impact}, ${v.nodes.length})`).join(", "));
  }
  const summary = blocking.map((v) => ({
    id: v.id,
    impact: v.impact,
    help: v.help,
    targets: v.nodes.slice(0, 5).map((n) => {
      // Colour-contrast findings carry the measured colours; include them so a
      // failure is actionable from the CI log alone.
      const data = n.any[0]?.data as { fgColor?: string; bgColor?: string; contrastRatio?: number } | undefined;
      const colours = data?.fgColor ? ` (${data.fgColor} on ${data.bgColor}, ${data.contrastRatio}:1)` : "";
      return `${n.target.join(" ")}${colours}`;
    }),
  }));
  expect(summary, `${label}: serious/critical axe violations`).toEqual([]);
}

test.describe("Accessibility (axe)", () => {
  // Sign-in + page load + a full axe scan; the default 30 s is tight on CI.
  test.describe.configure({ timeout: 90_000 });
  // One desktop pass is enough for rule coverage; the mobile project checks the drawer.
  for (const theme of THEMES) {
    test(`sign-in page has no serious violations (${theme})`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== "chromium", "Desktop project only.");
      await useTheme(page, theme);
      await page.goto("/login");
      test.skip(!new URL(page.url()).pathname.startsWith("/login"), "Open-access mode: no sign-in page.");
      await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
      await expectNoSeriousViolations(page, `/login [${theme}]`);
    });

    for (const path of APP_PAGES) {
      test(`${path} has no serious violations (${theme})`, async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== "chromium", "Desktop project only.");
        await useTheme(page, theme);
        await openApp(page, path);
        await expect(page.getByRole("main")).toBeVisible();
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await expectNoSeriousViolations(page, `${path} [${theme}]`);
      });
    }

    test(`mobile navigation drawer has no serious violations (${theme})`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== "mobile-chrome", "Mobile project only.");
      await useTheme(page, theme);
      await openApp(page, "/");
      await page.getByRole("button", { name: /open navigation/i }).click();
      await expect(page.getByRole("dialog", { name: /navigation/i })).toBeVisible();
      await expectNoSeriousViolations(page, `drawer [${theme}]`);
    });
  }
});
