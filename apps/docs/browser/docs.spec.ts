/** Verifies reader journeys through native Blume navigation, discovery and copied examples. */
import { expect, test } from "@playwright/test";
import redirects from "../redirects.json" with { type: "json" };

test("legacy URLs resolve directly, including their target anchors", async ({ request, page }) => {
  test.setTimeout(120_000);
  for (const { from, to, status } of redirects) {
    const response = await request.get(from, { maxRedirects: 0 });
    expect(response.status(), from).toBe(status);
    const location = new URL(response.headers().location!, "http://127.0.0.1:3002");
    expect(location.pathname + location.hash, from).toBe(to);
    expect((await request.get(location.pathname, { maxRedirects: 0 })).status(), to).toBe(200);
    if (location.hash) {
      await page.goto(location.pathname);
      await expect(
        page.locator(`[id="${decodeURIComponent(location.hash.slice(1))}"]`),
      ).toHaveCount(1);
    }
  }
});

test("search exposes authored sections and supports keyboard selection", async ({ page }) => {
  await page.goto("/docs");
  for (const [query, path, section] of [
    ["create app", "/docs/learn/create-an-app", "Get started"],
    ["bucket configuration", "/docs/build/buckets", "Build"],
    ["upload file", "/guides/storage/upload-product-images", "Guides"],
    ["defineBucket", "/docs/build/buckets/define", "Build"],
    ["defineApp", "/docs/concepts/application", "Concepts"],
    ["defineEnv", "/docs/concepts/environment", "Concepts"],
    ["defineConfig", "/docs/concepts/application", "Concepts"],
  ]) {
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByRole("combobox").fill(query!);
    const result = page.locator(`[data-blume-search-results] a[href="${path}"]`).first();
    await expect(result).toBeVisible();
    await expect(result).toContainText(section!);
    if (query === "create app")
      await expect(page.locator("[data-blume-search-results] a").first()).toHaveAttribute(
        "href",
        path!,
      );
    // Native search inputs clear their query before Escape dismisses the dialog.
    await page.keyboard.press("Escape");
    await expect(page.getByRole("combobox")).toHaveValue("");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("combobox")).not.toBeVisible();
  }
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("combobox").fill("create app");
  await expect(
    page.locator('[data-blume-search-results] a[href="/docs/learn/create-an-app"]').first(),
  ).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/docs\/learn\/create-an-app/);
});

test("build pages have contextual navigation and guides have curated next actions", async ({
  page,
}) => {
  await page.goto("/docs/build/buckets/define");
  // The sidebar opens on the page's own group: its overview, the current page and its siblings.
  const sidebar = page.getByRole("complementary", { name: "Primary", exact: true });
  await expect(sidebar.getByRole("link", { name: "Buckets", exact: true })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Define a bucket", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    sidebar.getByRole("link", { name: "Upload, read and delete files", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("complementary", { name: "On this page", exact: true }),
  ).toBeVisible();
  await page.goto("/guides/storage/upload-product-images");
  await expect(page.getByRole("heading", { name: /^Related tasks/ })).toBeVisible();
  await expect(
    page.locator('main [data-blume-card] a[href="/docs/build/buckets/upload"]'),
  ).toBeVisible();
  await page.goto("/docs/learn/create-an-app");
  await expect(page.getByRole("link", { name: /Add an Orders endpoint/ }).first()).toBeVisible();
});

test("configuration APIs are reachable directly from the reference overview", async ({ page }) => {
  for (const [name, path] of [
    ["defineApp", "app"],
    ["defineEnv", "config"],
  ]) {
    await page.goto("/docs/api");
    await page.getByRole("main").getByRole("link", { name: name!, exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`/docs/api/${path}/${name!.toLowerCase()}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name!);
    await expect(page.locator("#signature")).toBeVisible();
  }
});

test("public exports lead from package imports to React, provider, testing and tooling contracts", async ({
  page,
}) => {
  for (const [name, slug] of [
    ["RelkitClientProvider", "client"],
    ["useRelkitClient", "client"],
    ["defineProviderAdapter", "provider"],
    ["createTestBucketFake", "testing"],
    ["normalizeCreateOptions", "create-relkit"],
  ]) {
    await page.goto(`/docs/api/${slug}#all-exported-apis`);
    // The package page leads to authored guidance as well as to each symbol's own page.
    await expect(
      page
        .getByRole("main")
        .locator('a[href^="/docs/"]:not([href^="/docs/api"]), a[href^="/guides/"]')
        .first(),
    ).toBeVisible();
    const link = page.getByRole("table").getByRole("link", { name: name!, exact: true }).first();
    await expect(link).toBeVisible();
    const href = `/docs/api/${slug}/${name!.toLowerCase()}`;
    await expect(link).toHaveAttribute("href", href);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name!);
    await expect(
      page.getByRole("main").locator(`a[href="/docs/api/${slug}"]`).first(),
    ).toBeVisible();
  }
  await page.goto("/docs/api/public");
  await expect(page.getByRole("heading", { level: 1, name: "All public APIs" })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("@relkit/client/react");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

// Search indexes the API reference at a lower weight than authored pages: an API name finds its
// own reference page and the authored page that shows it in use.
test("search finds API references and suggests authored API and CLI usage", async ({ page }) => {
  await page.goto("/docs");
  for (const [query, path, reference] of [
    [
      "RelkitClientProvider",
      "/guides/frontend/connect-react",
      "/docs/api/client/relkitclientprovider",
    ],
    [
      "defineProviderAdapter",
      "/docs/integrations/author-a-provider",
      "/docs/api/provider/defineprovideradapter",
    ],
    ["createTestBucketFake", "/docs/operate/testing", "/docs/api/testing/createtestbucketfake"],
    [
      "normalizeCreateOptions",
      "/docs/operate/cli",
      "/docs/api/create-relkit/normalizecreateoptions",
    ],
    ["CLI", "/docs/operate/cli", undefined],
  ]) {
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByRole("combobox").fill(query!);
    const results = page.locator("[data-blume-search-results]");
    await expect(results.locator(`a[href="${path}"]`).first()).toBeVisible();
    if (reference) await expect(results.locator(`a[href="${reference}"]`).first()).toBeVisible();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
  }
});

test("examples and page Markdown copy expanded source", async ({ page, context, request }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/guides/storage/upload-product-images");
  await page.getByRole("button", { name: "Copy code", exact: true }).first().click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("bun add");
  await page.getByRole("button", { name: "Copy as Markdown", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain("defineBucket");
  const markdown = await request.get("/guides/storage/upload-product-images.md");
  expect(markdown.ok()).toBe(true);
  expect(await markdown.text()).not.toContain("<include");
  expect(await markdown.text()).toContain("uploadAssets");
});

test("mobile navigation reaches a build page without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/docs/build/buckets");
  await page.getByRole("button", { name: "Toggle navigation", exact: true }).click();
  await page
    .getByRole("complementary", { name: "Primary", exact: true })
    .getByRole("link", { name: "Upload, read and delete files", exact: true })
    .click();
  await expect(page).toHaveURL(/\/docs\/build\/buckets\/upload$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
