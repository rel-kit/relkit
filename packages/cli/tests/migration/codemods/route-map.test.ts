/**
 * Rule `route-map` (design D8): `defineRoute` exports and a `defineServiceRoutes` map become one
 * `defineRoutes` map with function names. Options, raw handlers and their `dependencies` move with
 * their method; an explicit raw `id` that differs from the derived one stays; a file the rule cannot
 * move as a whole stays with a finding. A second run changes nothing.
 */
import { describe, expect, test } from "bun:test";
import { routeMapRule } from "../../../src/migration/code-rules/route-map.js";
import { testContext } from "./fixture.js";

const orders = "src/services/orders";
const base = {
  [`${orders}/service.ts`]: `import { defineService } from "relkit/services";
import { getOrder } from "./functions/get-order.function.js";
import { deleteOrder as removeOrder } from "./functions/delete-order.function.js";
import { exportOrders } from "./jobs/export-orders.job.js";
export const orders = defineService({ functions: { getOrder, deleteOrder: removeOrder }, jobs: { exportOrders } });
`,
  [`${orders}/functions/get-order.function.ts`]:
    'import { defineFunction } from "relkit";\nexport const getOrder = defineFunction({ input, output, handler });\n',
  [`${orders}/jobs/export-orders.job.ts`]:
    'import { defineJob } from "relkit/jobs";\nexport const exportOrders = defineJob({ id: "orders.export-orders", task: "orders.exportOrders" });\n',
  [`${orders}/functions/delete-order.function.ts`]:
    'import { defineFunction } from "relkit";\nexport const deleteOrder = defineFunction({ input, output, handler });\n',
};

/** Runs the rule over one route file and checks that a second run changes nothing. */
function migrate(path: string, text: string) {
  const context = testContext({ sources: new Map(Object.entries({ ...base, [path]: text })) });
  expect(routeMapRule.appliesTo(path)).toBe(true);
  const result = routeMapRule.apply({ path, text }, context);
  const again = routeMapRule.apply({ path, text: result.text }, context);
  expect(again.text).toBe(result.text);
  return { text: result.text, messages: result.findings.map(({ message }) => message) };
}

describe("route-map", () => {
  test("defineRoute exports become one map; a differing raw id and dependencies stay", () => {
    const { text, messages } = migrate(
      "src/routes/orders/[orderId]/route.ts",
      `import { defineRoute } from "relkit/routes";
import { orders } from "../../../services/orders/service.js";
import { deleteOrder } from "../../../services/orders/functions/delete-order.function.js";

export const GET = defineRoute({ target: orders.getOrder });

// Deletion answers 202.
export const DELETE = defineRoute({ target: deleteOrder, successStatus: 202 });

export const POST = defineRoute({
  id: "orders.touch",
  dependencies: { jobs: ["orders.exportOrders"] },
  handler: async (request, relkit) => Response.json(await relkit.jobs.orders.exportOrders.trigger({})),
});

export const PUT = defineRoute({
  id: "route.put.orders.by-order-id",
  handler: async () => new Response(null),
});
`,
    );
    expect(text).toBe(`import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: "orders.getOrder",
  // Deletion answers 202.
  DELETE: { target: "orders.deleteOrder", successStatus: 202 },
  POST: {
    id: "orders.touch",
    dependencies: { jobs: ["orders.exportOrders"] },
    handler: async (request, relkit) => Response.json(await relkit.jobs.orders.exportOrders.trigger({})),
  },
  PUT: {
    handler: async () => new Response(null),
  },
});
`);
    expect(messages).toEqual([
      "Moved GET, DELETE, POST, PUT into one defineRoutes map; every route ID stays the same.",
    ]);
  });

  test("a raw handler that reads service members declares them and reads its clients", () => {
    const { text, messages } = migrate(
      "src/routes/orders/export/route.ts",
      `import { defineRoute } from "relkit/routes";
import { orders } from "../../../services/orders/service.js";

export const GET = defineRoute({ target: orders.getOrder });

export const POST = defineRoute({
  id: "orders.export",
  handler: async (request) => {
    const run = await orders.exportOrders.trigger(await request.json());
    return Response.json(await orders.getOrder(run), { status: 202 });
  },
});
`,
    );
    expect(text).toBe(`import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: "orders.getOrder",
  POST: {
    id: "orders.export",
    dependencies: { functions: ["orders.getOrder"], jobs: ["orders.exportOrders"] },
    handler: async (request, relkit) => {
      const run = await relkit.jobs.orders.exportOrders.trigger(await request.json());
      return Response.json(await relkit.functions.orders.getOrder(run), { status: 202 });
    },
  },
});
`);
    expect(messages).toHaveLength(1);
    const kept = migrate(
      "src/routes/orders/export/route.ts",
      `import { defineRoute } from "relkit/routes";
import { orders } from "../../../services/orders/service.js";

export const POST = defineRoute({ handler: async (request) => orders.unknown(request) });
`,
    );
    expect(kept.text).toContain('import { orders } from "../../../services/orders/service.js";');
    expect(kept.text).toContain("POST: { handler: async (request) => orders.unknown(request) }");
    expect(kept.messages[1]).toContain("The handler still reads orders.unknown.");
  });

  test("a defineServiceRoutes map is rewritten in place with function names", () => {
    const { text } = migrate(
      "src/routes/orders/route.ts",
      `import { defineServiceRoutes, http } from "relkit/routes";
import { orders } from "../../services/orders/service.js";

export default defineServiceRoutes(orders, {
  GET: "getOrder",
  // Deletion answers 202.
  DELETE: { member: "deleteOrder", successStatus: 202 },
  HEAD: { member: "getOrder" },
  PUT: { member: "getOrder", request: http.input({ id: http.path("id") }) },
});
`,
    );
    expect(text).toBe(`import { defineRoutes, http } from "relkit/routes";

export const routes = defineRoutes({
  GET: "orders.getOrder",
  // Deletion answers 202.
  DELETE: { target: "orders.deleteOrder", successStatus: 202 },
  HEAD: "orders.getOrder",
  PUT: { target: "orders.getOrder", request: http.input({ id: http.path("id") }) },
});
`);
  });

  test("a factory from the root module is replaced by defineRoutes from relkit/routes", () => {
    const { text } = migrate(
      "src/routes/orders/route.ts",
      `import { defineRoute, getRelkit } from "relkit";
import { getOrder } from "../../services/orders/functions/get-order.function.js";

export const GET = defineRoute({ target: getOrder, client: { operation: "query" } });
`,
    );
    expect(text).toBe(`import { getRelkit } from "relkit";
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: { target: "orders.getOrder", client: { operation: "query" } },
});
`);
  });

  test("a file the rule cannot move as a whole stays, and the finding says why", () => {
    const before = `import { defineRoute } from "relkit/routes";
import { orders } from "../../services/orders/service.js";
import { thing } from "some-package";

export const GET = defineRoute({ target: orders.getOrder });
export const POST = defineRoute({ target: thing });
`;
    const { text, messages } = migrate("src/routes/orders/route.ts", before);
    expect(text).toBe(before);
    expect(messages).toEqual([
      "The routes stay. thing is not imported from a file of this project.",
    ]);
    const unexported = `import { defineRoute } from "relkit/routes";
const get = defineRoute({ handler: async () => new Response(null) });
export { get as GET };
`;
    const second = migrate("src/routes/orders/route.ts", unexported);
    expect(second.text).toBe(unexported);
    expect(second.messages[0]).toContain("not an exported method");
  });

  test("an Effect route factory is listed, not moved", () => {
    const before = `import { defineRouteEffect } from "relkit/effect";
export const GET = defineRouteEffect({ handler: async () => new Response(null) });
`;
    const { text, messages } = migrate("src/routes/orders/route.ts", before);
    expect(text).toBe(before);
    expect(messages[0]).toContain("defineRoutesEffect by hand");
  });
});
