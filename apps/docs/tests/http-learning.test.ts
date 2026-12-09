/** Checks authored HTTP guidance, grouped route examples and native catalog links using finite read-only source assertions. */
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { features } from "../scripts/feature-catalog.js";
import { renderRelated } from "../scripts/generate-guides.js";
import { guideGroups, guideRelations } from "../scripts/guide-catalog.js";
import { httpGuideGroup } from "../scripts/http-guide-catalog.js";
const content = resolve(import.meta.dir, "../content");
/** Reads one owned HTTP guide at the native synchronous test boundary.
 * @param page - HTTP guide path selected by this suite.
 * @returns Original guide text; missing input fails the native test.
 */
const read = (page: string) =>
  readFileSync(resolve(content, `docs/build/routes/${page}.mdx`), "utf8");
test("connects Services to Routes without changing existing HTTP guide URLs", async () => {
  expect(guideGroups.map(({ directory }) => directory).slice(0, 5)).toEqual([
    "docs/learn",
    "docs/learn/concepts",
    "docs/build/services",
    "docs/build/routes",
    "docs/modules/events",
  ]);
  expect((await import("../content/docs/build/routes/meta.js")).default).toMatchObject({
    title: "Routes",
    pages: httpGuideGroup.pages,
  });
  expect(
    guideRelations.find(({ path }) => path === "docs/build/services/define")?.next,
  ).toBeUndefined();
  const relation = guideRelations.find(({ path }) => path === "docs/build/services/define");
  if (relation === undefined) throw new Error("The Define a service guide relation is missing");
  expect(renderRelated(relation)).not.toContain("Next step");
  expect(features.find(({ id }) => id === "http")?.guide).toBe("docs/build/routes/define");
  for (const page of httpGuideGroup.pages) {
    const source = read(page);
    expect((source.match(/^## .+$/gm) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(source).toContain(`/_snippets/generated/related/docs-build-routes-${page}.mdx`);
    if (page !== "index") expect(read("index")).toContain(`](/docs/build/routes/${page})`);
  }
});
test("tests a route over HTTP with the API starter's integration test", async () => {
  const tutorial = read("define");
  expect(tutorial).toContain("templates/default/v1/api/tests/integration/orders.route.test.ts");
  expect(tutorial).toContain("/docs/learn/first-route");
  expect(tutorial).toContain("bun run check");
  expect(tutorial).toContain("bun run typecheck");
  expect(tutorial).toContain("bun test tests/integration/orders.route.test.ts");
  expect(tutorial).toContain("`422`");
  expect(tutorial).toContain("test harness");
});
test("documents raw handlers and that the generated client calls the REST routes", async () => {
  expect(read("raw-handlers")).toContain("`ALL` is reserved for mounting Better Auth");
  expect(read("raw-handlers")).toContain("OpenAPI and generated-client operation");
  const transports = readFileSync(resolve(content, "docs/build/client/transports.mdx"), "utf8");
  expect(transports).toContain("sends the route's own REST request");
  expect(transports).toContain("/_relkit/v1/rpc");
  expect(read("rate-limits")).toContain(
    "examples/commerce/src/services/orders/cache/rate-limits.cache.ts",
  );
  expect(read("rate-limits")).toContain("not hashed");
  expect(read("middleware")).toContain("not token verification");
  expect(read("set-status-and-headers")).toContain("Declarations are not branch handlers");
});
