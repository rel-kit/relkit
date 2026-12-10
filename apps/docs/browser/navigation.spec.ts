/** Exercises the shared header, the in-place sidebar groups and the landing brand at desktop and mobile breakpoints. */
import { expect, test } from "@playwright/test";

test("common links and section sublinks remain available without duplicate destinations", async ({
  page,
}) => {
  // The banner carries the common destinations; the sidebar shows the current section's links.
  for (const [route, sublink] of [
    ["/docs", "Quickstart"],
    ["/docs/learn/create-an-app", "Core concepts"],
    ["/docs/build/buckets/define", "Uploads"],
    ["/guides/storage/upload-product-images", "Connect React"],
    ["/docs/api/buckets", "CLI reference"],
  ] as const) {
    await page.goto(route);
    const banner = page.getByRole("banner");
    for (const name of ["Docs", "API reference", "Blog", "Changelog", "GitHub"]) {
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
  // Buckets sit in the collapsed Storage and cache group, a native disclosure.
  const storage = sidebar.locator("details > summary").filter({ hasText: "Storage and cache" });
  await storage.focus();
  await storage.press("Enter");
  await expect(storage.locator("xpath=..")).toHaveAttribute("open", "");
  await sidebar.getByRole("link", { name: "Uploads", exact: true }).click();
  await expect(page).toHaveURL(/\/docs\/build\/buckets\/upload$/);
  await expect(
    page.getByRole("button", { name: "Toggle navigation", exact: true }),
  ).toHaveAttribute("aria-expanded", "false");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const [width, height] of [
  [1280, 800],
  [375, 812],
] as const) {
  test(`at ${width}px the sidebar remembers the groups a reader opened and where the list was`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const toggle = page.getByRole("button", { name: "Toggle navigation", exact: true });
    const openDrawer = async () => {
      if (width < 1024) await toggle.click();
    };
    const sidebar = page.getByRole("complementary", { name: "Primary", exact: true });
    const group = (label: string) =>
      sidebar.locator("details").filter({
        has: page.locator(":scope > summary", { hasText: new RegExp(`^${label}$`, "u") }),
      });
    const chevron = (label: string) => group(label).locator(":scope > summary > span:last-child");
    const list = page.locator("[data-blume-nav-drawer]").first();

    const scroll = () => list.evaluate((element) => element.scrollTop);
    // The chevron toggles a group; a group's label links its own page.
    const toggleGroup = (label: string) => chevron(label).click();

    await page.goto("/docs");
    await openDrawer();
    // A closed group's chevron points down; an open one points up. Never sideways.
    await expect(chevron("Routes")).toHaveCSS("rotate", "90deg");
    for (const label of ["Routes", "Database", "About"]) await toggleGroup(label);
    await expect(chevron("Routes")).toHaveCSS("rotate", "-90deg");
    const faq = sidebar.getByRole("link", { name: "FAQ", exact: true });
    await faq.scrollIntoViewIfNeeded();
    const scrolled = await scroll();
    expect(scrolled).toBeGreaterThan(0);
    await faq.click();
    await expect(page).toHaveURL(/\/docs\/faq$/u);
    await openDrawer();
    for (const label of ["Routes", "Database", "About"])
      await expect(group(label)).toHaveAttribute("open", "");
    expect(Math.abs((await scroll()) - scrolled)).toBeLessThan(40);

    // Back keeps the list where the reader left it, with the same groups open.
    await page.goBack();
    await expect(page).toHaveURL(/\/docs$/u);
    await openDrawer();
    for (const label of ["Routes", "Database", "About"])
      await expect(group(label)).toHaveAttribute("open", "");
    expect(Math.abs((await scroll()) - scrolled)).toBeLessThan(40);

    // A group closed by hand stays closed on the next page load.
    await toggleGroup("Routes");
    await expect(group("Routes")).not.toHaveAttribute("open", "");
    await page.goto("/docs/learn/installation");
    await openDrawer();
    await expect(group("Routes")).not.toHaveAttribute("open", "");
    await expect(group("Database")).toHaveAttribute("open", "");
  });
}
