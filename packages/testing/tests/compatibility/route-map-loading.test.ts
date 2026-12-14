/** Loads the routes of a route file that exports its route map as `routes`, as `defineRoutes` files do. */
import { afterAll, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { loadTestRoutes } from "../../src/application-routes.ts";

// Inside the package, so the route file resolves `relkit` from the workspace.
const root = await mkdtemp(join(import.meta.dir, ".route-map-"));
afterAll(() => rm(root, { recursive: true, force: true }));

test("a route map exported as routes gives one test route per method", async () => {
  await mkdir(join(root, "src/routes/orders"), { recursive: true });
  await writeFile(
    join(root, "src/routes/orders/route.ts"),
    [
      'import { defineFunction } from "relkit/functions";',
      'import { defineRoute } from "relkit/routes";',
      'import { s } from "relkit/schema";',
      "const createOrder = defineFunction({",
      '  id: "orders.create",',
      "  input: s.object({ sku: s.string() }),",
      "  output: s.object({ orderId: s.string() }),",
      "  handler: async ({ sku }) => ({ orderId: sku }),",
      "});",
      "export const routes = { POST: defineRoute({ target: createOrder }) };",
      "",
    ].join("\n"),
  );

  const routes = await loadTestRoutes(root);

  expect(routes.map((route) => [route.method, route.path])).toEqual([["POST", "/orders"]]);
});

test("a raw entry of a route map serves its own method, ALL included", async () => {
  await mkdir(join(root, "src/routes/legacy"), { recursive: true });
  await writeFile(
    join(root, "src/routes/legacy/route.ts"),
    [
      'import { defineRoutes } from "relkit/routes";',
      "export const routes = defineRoutes({",
      '  GET: { handler: () => new Response("get") },',
      '  ALL: { handler: () => new Response("all") },',
      "});",
      "",
    ].join("\n"),
  );

  const routes = await loadTestRoutes(root);

  expect(routes.filter((route) => route.path === "/legacy").map((route) => route.method)).toEqual([
    "ALL",
    "GET",
  ]);
});
