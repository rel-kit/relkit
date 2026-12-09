/** Exercises the shared header, the drill-down sidebar and the landing brand at desktop and mobile breakpoints. */
import { expect, test } from "@playwright/test";

test("common links and section sublinks remain available without duplicate destinations", async ({
  page,
}) => {
  // The banner carries the common destinations; the sidebar shows the current section's links.
  for (const [route, sublink] of [
    ["/docs", "Quickstart"],
    ["/docs/learn/create-an-app", "Concepts"],
    ["/docs/build/buckets/define", "Upload, read and delete files"],
    ["/guides/storage/upload-product-images", "Call your API from React"],
    ["/docs/api/buckets", "CLI reference"],
  ] as const) {
    await page.goto(route);
    const banner = page.getByRole("banner");
    for (const name of ["Docs", "Guides", "Reference", "GitHub"]) {
      await expect(banner.getByRole("link", { name, exact: true }).first()).toBeVisible();
    }
    const sidebar = page.getByRole("complementary", { name: "Primary", exact: true });
    await expect(sidebar.getByRole("link", { name: sublink, exact: true })).toBeVisible();
    const hrefs = await sidebar
      .locator("a[href]")
      .evaluateAll((links) =>
        links.filter((link) => link.checkVisibility()).map((link) => link.getAttribute("href")),
      );
    expect(new Set(hrefs).size, route).toBe(hrefs.length);
    await expect(sidebar.locator(`a[href="${route}"]`).filter({ visible: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(
      banner.getByRole("link", { name: "RelKit", exact: true }).locator("svg"),
    ).toBeVisible();
  }
});

test("mobile readers can open a different section with the keyboard and follow its sublink", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/docs/learn/create-an-app");
  await page.getByRole("button", { name: "Toggle navigation", exact: true }).click();
  const sidebar = page.getByRole("complementary", { name: "Primary", exact: true });
  const buckets = sidebar.getByRole("button", { name: "Buckets", exact: true });
  await buckets.focus();
  await buckets.press("Enter");
  await expect(buckets).toHaveAttribute("aria-expanded", "true");
  await sidebar.getByRole("link", { name: "Upload, read and delete files", exact: true }).click();
  await expect(page).toHaveURL(/\/docs\/build\/buckets\/upload$/);
  await expect(
    page.getByRole("button", { name: "Toggle navigation", exact: true }),
  ).toHaveAttribute("aria-expanded", "false");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
