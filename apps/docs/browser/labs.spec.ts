/** Checks the Labs badge on Labs pages and in the sidebar, its absence on Core pages (Realtime, agents and the database capabilities among them), and the published maturity table. */
import { expect, test } from "@playwright/test";

test("a Labs guide shows the Labs badge on the page and in the sidebar", async ({ page }) => {
  await page.goto("/docs/modules/jobs/providers/inngest");
  const notice = page.locator("[data-labs-badge]");
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("Labs");
  await expect(notice).toContainText("can change in any release");
  await expect(notice.getByRole("link")).toHaveAttribute("href", "/docs/maturity");
  const sidebar = page.getByRole("complementary", { name: "Primary", exact: true });
  const row = sidebar.locator('a[href="/docs/modules/jobs/providers/inngest"]').first();
  await expect(row).toContainText("Labs");
});

test("a Core guide shows no Labs badge", async ({ page }) => {
  await page.goto("/docs/modules/storage");
  await expect(page.locator("[data-labs-badge]")).toHaveCount(0);
});

test("the realtime guides show no Labs badge on the page or in the sidebar", async ({ page }) => {
  for (const route of [
    "/docs/modules/realtime",
    "/docs/modules/realtime/access",
    "/docs/modules/realtime/react",
    "/docs/modules/realtime/presence",
    "/docs/modules/realtime/recovery",
    "/docs/modules/realtime/providers",
  ]) {
    await page.goto(route);
    await expect(page.locator("[data-labs-badge]")).toHaveCount(0);
  }
  const sidebar = page.getByRole("complementary", { name: "Primary", exact: true });
  const row = sidebar.locator('a[href="/docs/modules/realtime"]').first();
  await expect(row).toContainText("Realtime");
  await expect(row).not.toContainText("Labs");
});

test("the agent guides show no Labs badge on the page or in the sidebar", async ({ page }) => {
  const routes = [
    "/docs/modules/ai/adapters",
    "/docs/modules/ai/native-runtime",
    "/docs/modules/ai/deepagents",
    "/docs/modules/ai/ai-sdk",
    "/docs/modules/ai/graphs-persistence",
  ];
  for (const route of routes) {
    await page.goto(route);
    await expect(page.locator("[data-labs-badge]")).toHaveCount(0);
  }
  const sidebar = page.getByRole("complementary", { name: "Primary", exact: true });
  for (const route of routes)
    await expect(sidebar.locator(`a[href="${route}"]`).first()).not.toContainText("Labs");
});

test("the database guides show no Labs badge on the page or in the sidebar", async ({ page }) => {
  const routes = [
    "/docs/modules/database/filters",
    "/docs/modules/database/read-replicas",
    "/docs/modules/database/views",
    "/docs/modules/database/hooks-and-audit",
  ];
  for (const route of routes) {
    await page.goto(route);
    await expect(page.locator("[data-labs-badge]")).toHaveCount(0);
  }
  const sidebar = page.getByRole("complementary", { name: "Primary", exact: true });
  for (const route of routes)
    await expect(sidebar.locator(`a[href="${route}"]`).first()).not.toContainText("Labs");
});

test("the maturity page lists Core and Labs features", async ({ page }) => {
  await page.goto("/docs/maturity");
  await expect(page.getByRole("heading", { level: 1, name: "Core and Labs" })).toBeVisible();
  const core = page.locator("table").first();
  const labs = page.locator("table").nth(1);
  await expect(core).toContainText("Built-in telemetry");
  await expect(core).toContainText("Realtime");
  await expect(core).toContainText("Agent adapters (LangChain, DeepAgents and AI SDK)");
  await expect(core).toContainText("Graph workflows");
  for (const feature of [
    "Database filters",
    "Read replicas",
    "Database views",
    "Entity hooks and audit trail",
  ])
    await expect(core).toContainText(feature);
  for (const feature of ["Inngest job adapter", "Trigger.dev job adapter"])
    await expect(labs).toContainText(feature);
  await expect(
    page
      .getByRole("complementary", { name: "Primary", exact: true })
      .locator('a[href="/docs/maturity"]'),
  ).toBeVisible();
});
