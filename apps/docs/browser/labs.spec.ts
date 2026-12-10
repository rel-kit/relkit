/** Checks the Labs badge on Labs pages and in the sidebar, its absence on Core pages (Realtime, agents and the database capabilities among them), and the published maturity table. */
import { expect, test } from "@playwright/test";

test("a Labs guide shows the Labs badge on the page and in the sidebar", async ({ page }) => {
  await page.goto("/docs/integrations/inngest");
  const notice = page.locator("[data-labs-badge]");
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("Labs");
  await expect(notice).toContainText("can change in any release");
  await expect(notice.getByRole("link")).toHaveAttribute("href", "/docs/maturity");
  const sidebar = page.getByRole("complementary", { name: "Primary", exact: true });
  const row = sidebar.locator('a[href="/docs/integrations/inngest"]').first();
  await expect(row).toContainText("Labs");
});

test("a Core guide shows no Labs badge", async ({ page }) => {
  await page.goto("/docs/build/buckets");
  await expect(page.locator("[data-labs-badge]")).toHaveCount(0);
});

test("the realtime guides show no Labs badge on the page or in the sidebar", async ({ page }) => {
  for (const route of [
    "/docs/build/realtime",
    "/docs/build/realtime/access",
    "/docs/build/realtime/react",
    "/docs/build/realtime/presence",
    "/docs/build/realtime/recovery",
    "/docs/integrations/redis",
  ]) {
    await page.goto(route);
    await expect(page.locator("[data-labs-badge]")).toHaveCount(0);
  }
  const sidebar = page.getByRole("complementary", { name: "Primary", exact: true });
  const row = sidebar.locator('a[href="/docs/build/realtime"]').first();
  await expect(row).toContainText("Realtime");
  await expect(row).not.toContainText("Labs");
});

test("the agent guides show no Labs badge on the page or in the sidebar", async ({ page }) => {
  const routes = [
    "/docs/build/agents/adapters",
    "/docs/integrations/langchain",
    "/docs/build/agents/deepagents",
    "/docs/integrations/ai-sdk",
    "/docs/build/agents/graphs",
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
    "/docs/build/database/filters",
    "/docs/build/database/read-replicas",
    "/docs/build/database/views",
    "/docs/build/database/hooks-and-audit",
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
  // The feature tables sit under the Core and Labs headings, after the tier summary.
  const tableUnder = (name: string) =>
    page
      .getByRole("heading", { level: 2, name: new RegExp(`^${name}#?$`, "u") })
      .locator("xpath=following::table[1]");
  const core = tableUnder("Core");
  const labs = tableUnder("Labs");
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
