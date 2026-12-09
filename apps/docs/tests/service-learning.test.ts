/** Checks service placement, native public authoring examples and linked capability guides through finite read-only source assertions. */
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { features } from "../scripts/feature-catalog.js";
import { guideGroups, guideRelations } from "../scripts/guide-catalog.js";
import { serviceGuideGroup } from "../scripts/service-guide-catalog.js";
const content = resolve(import.meta.dir, "../content");
/** Reads one owned service guide at the native synchronous test boundary.
 * @param page - Service guide path selected by this suite.
 * @returns Original guide text; missing input fails the native test.
 */
const read = (page: string, directory = "docs/build/services") =>
  readFileSync(resolve(content, `${directory}/${page}.mdx`), "utf8");
test("introduces Services after Concepts with source-backed, connected guides", async () => {
  expect(guideGroups.map(({ directory }) => directory).slice(0, 5)).toEqual([
    "docs/learn",
    "docs/learn/concepts",
    "docs/build/services",
    "docs/build/routes",
    "docs/modules/events",
  ]);
  expect((await import("../content/docs/build/services/meta.js")).default).toMatchObject({
    title: "Services",
    pages: serviceGuideGroup.pages,
  });
  expect(
    guideRelations.find(({ path }) => path === "docs/learn/concepts/environment")?.next,
  ).toBeUndefined();
  expect(features.find(({ id }) => id === "services")?.guide).toBe("docs/build/services/define");
  for (const page of serviceGuideGroup.pages) {
    const source = read(page);
    expect((source.match(/^## .+$/gm) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(source).toContain(`/_snippets/generated/related/docs-build-services-${page}.mdx`);
  }
});
test("routes code-placement questions into existing capability and HTTP guides", async () => {
  const organization = read("organization", "docs/modules/service");
  for (const path of [
    "docs/learn/concepts/functions",
    "docs/modules/events",
    "docs/modules/events/consume",
    "docs/build/jobs",
    "docs/build/jobs/schedule",
    "docs/modules/ai",
    "docs/modules/ai/tools",
    "guides/ai/build-an-offline-agent",
    "docs/modules/caching",
    "docs/modules/storage",
    "docs/modules/database",
    "docs/modules/database/schema",
    "docs/modules/database/models",
    "docs/modules/database/migrations",
    "docs/learn/concepts/schemas",
    "docs/learn/concepts/errors",
    "docs/modules/operations/testing",
  ]) {
    expect(organization).toContain(`](/${path})`);
  }
});
test("verifies a service operation with the API starter's unit test", async () => {
  const tutorial = read("define");
  expect(tutorial).toContain("templates/default/v1/api/tests/unit/orders.function.test.ts");
  expect(tutorial).toContain("/docs/learn/first-route");
  expect(tutorial).toContain("bun run check");
  expect(tutorial).toContain("bun run typecheck");
  expect(tutorial).toContain("bun test tests/unit/orders.function.test.ts");
});
