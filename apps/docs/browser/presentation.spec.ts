/** Protects native Blume presentation without losing keyboard access, examples or deep links. */
import { expect, test } from "@playwright/test";

test("section navigation and grouped capability cards render meaningful icons", async ({
  page,
}) => {
  await page.goto("/docs/build");
  // Section headings and group rows are plain text; the open Getting started pages carry icons.
  const sidebar = page.getByRole("complementary", { name: "Primary", exact: true });
  for (const name of ["Introduction", "Quickstart", "Installation", "Project structure"]) {
    const link = sidebar.getByRole("link", { name, exact: true }).filter({ visible: true }).first();
    await expect(link.locator("svg")).toBeVisible();
  }
  await expect(page.getByRole("heading", { name: "Data and background work" })).toBeVisible();
  const bucket = page.locator('main a[href="/docs/build/buckets"]');
  await expect(bucket).toContainText("Store files");
  await expect(bucket.locator("svg").first()).toBeVisible();
  await bucket.press("Enter");
  await expect(page).toHaveURL(/\/docs\/build\/buckets$/);
  // Overview pages lead with their tasks instead of a "Start here" callout.
  // Blume's heading anchor adds "#" to each section heading's accessible name.
  await expect(page.getByRole("heading", { level: 2, name: /^What you can do#?$/ })).toBeVisible();
});

test("walkthrough steps retain numbered headings and direct anchors", async ({ page }) => {
  await page.goto("/docs/learn/create-an-app#send-a-request");
  await expect(page.locator("[data-blume-step]")).toHaveCount(3);
  await expect(page.locator("#send-a-request")).toBeInViewport();
  await expect(page.locator("#send-a-request")).toContainText("3. Send a request");
  await expect(page.locator("[data-blume-step]").first().locator("svg").first()).toBeVisible();
  await expect(page.getByText("Before you begin", { exact: true })).toBeVisible();
});

test("the next link and the related links are visible without opening anything", async ({
  page,
  request,
}) => {
  // The Quickstart's next page in reading order is Installation; its Next section names the tutorial.
  await page.goto("/docs/learn/create-an-app");
  const next = page
    .getByRole("navigation", { name: "Pagination", exact: true })
    .getByRole("link", { name: "Next Installation", exact: true });
  await expect(next).toContainText("Installation");
  await expect(next.locator("svg").first()).toBeVisible();
  await expect(page.locator('main a[href="/docs/learn/first-route"]').first()).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: /^Related#?$/ })).toBeVisible();
  await expect(page.locator('main a[href="/docs/api/app"]').first()).toBeVisible();
  const markdown = await (await request.get("/docs/learn/create-an-app.md")).text();
  expect(markdown).toContain("/docs/learn/first-route");
  expect(markdown).toContain("## Related");
  expect(markdown).toContain("github.com/rel-kit/relkit");
});

test("tutorial navigation has one row with previous on the left and next on the right", async ({
  page,
}, testInfo) => {
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto("/docs/learn/first-route");
      const pagination = page.getByRole("navigation", { name: "Pagination", exact: true });
      const previous = pagination.getByRole("link", {
        name: "Previous Build the Orders API",
        exact: true,
      });
      const next = pagination.getByRole("link", {
        name: "Next Save and retrieve orders",
        exact: true,
      });
      await expect(page.locator('main a[href="/docs/learn/save-orders"]')).toHaveCount(1);
      await pagination.scrollIntoViewIfNeeded();
      const previousBox = await previous.boundingBox();
      const nextBox = await next.boundingBox();
      if (!previousBox || !nextBox) throw new Error("Tutorial navigation must be visible.");
      expect(previousBox.x + previousBox.width).toBeLessThan(nextBox.x);
      expect(previousBox.y).toBe(nextBox.y);
      await expect(next).toHaveCSS("text-align", "end");
      await expect(previous.locator(":scope > svg:first-child")).toBeVisible();
      await expect(next.locator(":scope > svg:last-child")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await pagination.screenshot({
        path: testInfo.outputPath(`tutorial-navigation-${width}-${colorScheme}.png`),
      });
    }
  }
  await page
    .getByRole("link", { name: "Next Save and retrieve orders", exact: true })
    .press("Enter");
  await expect(page).toHaveURL(/\/docs\/learn\/save-orders$/);
  await page
    .getByRole("link", { name: "Previous Add an Orders endpoint", exact: true })
    .press("Enter");
  await expect(page).toHaveURL(/\/docs\/learn\/first-route$/);
});

test("alternative setup tabs support keyboard selection and preserve both Markdown recipes", async ({
  page,
  request,
}) => {
  // The Integrations overview lost its setup tabs; the client build page keeps two alternatives.
  await page.goto("/docs/build/client/build-integration");
  const vite = page.getByRole("tab", { name: "Vite", exact: true });
  const next = page.getByRole("tab", { name: "Next.js", exact: true });
  await expect(vite).toHaveAttribute("aria-selected", "true");
  await vite.press("ArrowRight");
  await expect(next).toBeFocused();
  await expect(next).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel", { name: "Next.js", exact: true })).toContainText(
    "@relkit/client/build/next",
  );
  await next.press("Home");
  await expect(vite).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel", { name: "Vite", exact: true })).toContainText(
    "@relkit/client/build/vite",
  );
  const markdown = await (await request.get("/docs/build/client/build-integration.md")).text();
  for (const text of ["Vite", "Next.js", "@relkit/client/build/vite", "@relkit/client/build/next"])
    expect(markdown).toContain(text);
  expect(markdown).not.toContain("<include");
});

test("native presentation fits mobile layouts in both themes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const route of [
      "/docs/build",
      "/docs/operate/cli",
      "/docs/learn/installation",
      "/docs/integrations",
      "/docs/build/database",
      "/docs/operate/local-services",
      "/docs/integrations/redis",
      "/guides/storage/upload-product-images",
    ]) {
      await page.goto(route);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
  }
});

test("module walkthroughs preserve their outlines and related guide links", async ({ page }) => {
  for (const [route, heading, count] of [
    ["/docs/operate/local-services", "write-and-start-the-services", 3],
    ["/docs/build/auth/better-auth", "reach-the-auth-endpoints", 5],
    ["/docs/build/database/define", "choose-and-size-the-entry", 3],
    ["/docs/build/client/transports", "call-a-function-backed-route", 3],
    ["/docs/build/realtime/channels", "publish-an-update", 2],
    ["/docs/build/agents/tools", "turn-it-into-a-tool", 4],
    ["/docs/integrations/inngest", "submit-a-run", 2],
    ["/docs/operate/inspector", "follow-a-request", 3],
  ] as const) {
    await page.goto(`${route}#${heading}`);
    await expect(page.locator("[data-blume-step]")).toHaveCount(count);
    await expect(page.locator(`#${heading}`)).toBeInViewport();
    await expect(page.locator(`[data-blume-step] #${heading}`)).toBeVisible();
  }
  await page.goto("/docs/build/database#what-you-can-do");
  const transaction = page.locator('a[data-blume-card][href="/docs/build/database/transactions"]');
  await transaction.press("Enter");
  await expect(page).toHaveURL(/\/docs\/build\/database\/transactions$/);
  await expect(page.getByText("Before you begin", { exact: true })).toBeVisible();
  await page.goto("/guides/storage/upload-product-images#related-tasks");
  await page.locator('[data-blume-card] a[href="/docs/build/buckets/upload"]').press("Enter");
  await expect(page).toHaveURL(/\/docs\/build\/buckets\/upload$/);
});
