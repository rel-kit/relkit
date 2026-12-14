/**
 * `relkit rename` also renames the references by name of design D8 and D10: route-map targets and
 * entry `dependencies`, middleware `dependencies`, a tool's `target`, a job's `task`, an agent's
 * `tools`, a rate limit's `store`, `http.transform`, an `errors` list and `context.fail`.
 */
import { expect, test } from "bun:test";
import { planRename } from "../../src/rename/rename-plan.js";
import type { RenameRequest } from "../../src/rename/rename.types.js";

const orders = "src/services/orders";
const sources = new Map(
  Object.entries({
    [`${orders}/service.ts`]:
      'import { defineService } from "relkit";\nexport const orders = defineService({ functions: ["orders.getOrder"], tasks: ["orders.exportOrders"] });\n',
    [`${orders}/functions/get-order.function.ts`]: `import { defineFunction } from "relkit";
export const getOrder = defineFunction({
  errors: ["orders.notFound"],
  handler: async (input, context) => context.fail("orders.notFound", { id: input.id }),
});
`,
    [`${orders}/errors/not-found.error.ts`]:
      'import { defineError } from "relkit";\nexport const notFound = defineError({ data, message: "Missing" });\n',
    [`${orders}/tasks/export-orders.task.ts`]:
      'import { defineTask } from "relkit/tasks";\nexport const exportOrders = defineTask({ version: "1", handler });\n',
    [`${orders}/jobs/export-orders.job.ts`]:
      'import { defineJob } from "relkit/jobs";\nexport const exportOrders = defineJob({ task: "orders.exportOrders" });\n',
    [`${orders}/tools/lookup.tool.ts`]:
      'import { defineTool } from "relkit/tools";\nexport const lookup = defineTool({ target: "orders.getOrder", description: "Read" });\n',
    [`${orders}/agents/support.agent.ts`]:
      'import { defineAgent } from "relkit/agents";\nexport const support = defineAgent({ tools: ["orders.lookup"] });\n',
    [`${orders}/cache/prices.cache.ts`]:
      'import { defineCache } from "relkit/cache";\nexport const prices = defineCache({ key, value });\n',
    "src/routes/transforms/orders/normalize-id.transform.ts":
      'import { defineTransform } from "relkit/routes";\nexport const normalizeId = defineTransform({ schema });\n',
    "src/routes/middleware/auth.middleware.ts":
      'import { defineMiddleware } from "relkit/routes";\nexport const auth = defineMiddleware("/orders/*", { dependencies: { functions: ["orders.getOrder"] }, handler });\n',
    "src/routes/orders/route.ts": `import { defineRoutes, http } from "relkit/routes";
export const routes = defineRoutes({
  GET: "orders.getOrder",
  PUT: {
    target: "orders.getOrder",
    request: http.input({ id: http.transform("orders.normalizeId", http.path("id")) }),
    rateLimit: { limit: 5, store: "orders.prices" },
  },
  POST: { dependencies: { functions: ["orders.getOrder"] }, handler },
});
`,
  }),
);

/** Plans a rename and returns the new text of every changed file. */
function renamed(request: RenameRequest): ReadonlyMap<string, string | undefined> {
  const plan = planRename(sources, request);
  if ("code" in plan) throw new Error(plan.message);
  return plan.files;
}

test("a function rename renames route-map targets, tool targets and dependencies", () => {
  const files = renamed({ kind: "function", from: "orders.getOrder", to: "orders.fetchOrder" });
  const route = files.get("src/routes/orders/route.ts") ?? "";
  expect(route).toContain('GET: "orders.fetchOrder"');
  expect(route).toContain('target: "orders.fetchOrder"');
  expect(route).toContain('dependencies: { functions: ["orders.fetchOrder"] }');
  expect(route).not.toContain("orders.getOrder");
  expect(files.get(`${orders}/tools/lookup.tool.ts`)).toContain('target: "orders.fetchOrder"');
  expect(files.get("src/routes/middleware/auth.middleware.ts")).toContain('["orders.fetchOrder"]');
});

test("task, tool and cache renames rename a job's task, an agent's tools and a store", () => {
  const task = renamed({ kind: "task", from: "orders.exportOrders", to: "orders.exportAll" });
  expect(task.get(`${orders}/jobs/export-orders.job.ts`)).toContain('task: "orders.exportAll"');
  const tool = renamed({ kind: "tool", from: "orders.lookup", to: "orders.findOrder" });
  expect(tool.get(`${orders}/agents/support.agent.ts`)).toContain('tools: ["orders.findOrder"]');
  const cache = renamed({ kind: "cache", from: "orders.prices", to: "orders.rates" });
  expect(cache.get("src/routes/orders/route.ts")).toContain('store: "orders.rates"');
});

test("a transform rename moves its file and renames http.transform", () => {
  const plan = planRename(sources, {
    kind: "transform",
    from: "orders.normalizeId",
    to: "orders.trimId",
  });
  if ("code" in plan) throw new Error(plan.message);
  expect(plan.move).toEqual({
    from: "src/routes/transforms/orders/normalize-id.transform.ts",
    to: "src/routes/transforms/orders/trim-id.transform.ts",
  });
  expect(plan.files.get("src/routes/orders/route.ts")).toContain(
    'http.transform("orders.trimId", http.path("id"))',
  );
});

test("an error rename renames the errors list and context.fail", () => {
  const files = renamed({ kind: "error", from: "orders.notFound", to: "orders.missing" });
  const fn = files.get(`${orders}/functions/get-order.function.ts`) ?? "";
  expect(fn).toContain('errors: ["orders.missing"]');
  expect(fn).toContain('context.fail("orders.missing", { id: input.id })');
});
