/** Verifies that CLI discovery leads to an actionable workflow and back from exact command help. */
import { expect, test } from "@playwright/test";

test("CLI module connects discovery, a verified workflow, and command reference", async ({
  page,
}) => {
  await page.goto("/docs/operate/cli");
  await page
    .getByRole("main")
    .getByRole("link", { name: "Quickstart", exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/docs\/learn\/create-an-app$/);
  await expect(page.getByRole("main")).toContainText("bunx create-relkit@latest my-app");
  await page.goto("/docs/api/cli#relkit-build");
  await expect(page.locator("#relkit-build")).toBeVisible();
  await page.getByRole("link", { name: "Use the CLI", exact: true }).click();
  await expect(page).toHaveURL(/\/docs\/operate\/cli$/);
});

test("CLI search and mobile navigation expose authored instructions", async ({ page }) => {
  await page.goto("/docs");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("combobox").fill("CLI");
  const result = page.locator('[data-blume-search-results] a[href="/docs/operate/cli"]').first();
  await expect(result).toBeVisible();
  await expect(result).toContainText("Run and operate");
  await result.click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Toggle navigation", exact: true }).click();
  await page
    .getByRole("complementary", { name: "Primary", exact: true })
    .getByRole("link", { name: "Add files with relkit add", exact: true })
    .click();
  await expect(page).toHaveURL(/\/docs\/operate\/cli\/add$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Add files with relkit add");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
