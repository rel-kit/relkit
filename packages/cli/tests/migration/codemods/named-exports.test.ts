/**
 * Rule `named-exports`: a descriptor is exported by name under its word, every import of it is
 * rewritten, and no stored ID moves (design D2).
 */
import { describe, expect, test } from "bun:test";
import { namedExportsRule } from "../../../src/migration/code-rules/named-exports.js";
import { testContext } from "./fixture.js";

const root = "src/services/orders";
const withMaps =
  'import { defineService } from "relkit";\nimport createOrder from "./functions/create-order.function.js";\nexport default defineService({ functions: { createOrder } });\n';
const nameForm =
  'import { defineService } from "relkit";\nexport const orders = defineService({});\n';

/** Runs the rule over every file and checks that a second run changes nothing. */
function migrate(files: Record<string, string>) {
  const sources = new Map(Object.entries(files));
  const context = testContext({ sources });
  const out: Record<string, string> = {};
  const messages: string[] = [];
  for (const [path, text] of sources) {
    const result = namedExportsRule.apply({ path, text }, context);
    out[path] = result.text;
    messages.push(...result.findings.map(({ message }) => message));
  }
  const again = testContext({ sources: new Map(Object.entries(out)) });
  for (const [path, text] of Object.entries(out))
    expect(namedExportsRule.apply({ path, text }, again).text).toBe(text);
  return { out, messages };
}

describe("named-exports", () => {
  test("rewrites a default-exported const and its default import; the ID stays", () => {
    const fn = `${root}/functions/create-order.function.ts`;
    const { out } = migrate({
      [`${root}/service.ts`]: withMaps,
      [fn]: 'import { defineFunction } from "relkit";\nconst createOrder = defineFunction({ input, output, handler });\nexport default createOrder;\n',
    });
    expect(out[fn]).toBe(
      'import { defineFunction } from "relkit";\nexport const createOrder = defineFunction({ input, output, handler });\n',
    );
    expect(out[`${root}/service.ts`]).toContain(
      'import { createOrder } from "./functions/create-order.function.js";',
    );
    expect(out[`${root}/service.ts`]).toContain("export const orders = defineService(");
  });

  test("removing a trailing `export default x;` leaves no blank line at the end of the file", () => {
    const fn = `${root}/functions/create-order.function.ts`;
    const { out } = migrate({
      [`${root}/service.ts`]: withMaps,
      [fn]: 'import { defineFunction } from "relkit";\nconst createOrder = defineFunction({ input, output, handler });\n\nexport default createOrder;\n',
    });
    expect(out[fn]).toBe(
      'import { defineFunction } from "relkit";\nexport const createOrder = defineFunction({ input, output, handler });\n',
    );
  });

  test("removing a trailing `export default x;` reads `\\r\\n` line breaks too", () => {
    const fn = `${root}/functions/create-order.function.ts`;
    const { out } = migrate({
      [`${root}/service.ts`]: withMaps,
      [fn]: 'import { defineFunction } from "relkit";\r\nconst createOrder = defineFunction({ input, output, handler });\r\n\r\nexport default createOrder;\r\n',
    });
    expect(out[fn]).toBe(
      'import { defineFunction } from "relkit";\r\nexport const createOrder = defineFunction({ input, output, handler });\r\n',
    );
  });

  test("rewrites an inline default export and keeps a differing local name with an alias", () => {
    const email = "src/services/orders/emails/order-receipt.email.ts";
    const { out } = migrate({
      [`${root}/service.ts`]: nameForm,
      [email]:
        'import { defineEmail } from "relkit/emails";\nexport default defineEmail({ id: "orders.receipt", input });\n',
      "tests/receipt.test.ts":
        'import receiptEmail, { other } from "../src/services/orders/emails/order-receipt.email.js";\n',
    });
    expect(out[email]).toContain("export const receipt = defineEmail({");
    expect(out["tests/receipt.test.ts"]).toBe(
      'import { receipt as receiptEmail, other } from "../src/services/orders/emails/order-receipt.email.js";\n',
    );
  });

  test("gives a notification's default export its word", () => {
    const notification = "src/services/orders/notifications/order-shipped.notification.ts";
    const { out } = migrate({
      [`${root}/service.ts`]: nameForm,
      [notification]:
        'import { defineNotification } from "relkit/notifications";\nexport default defineNotification({ input, content });\n',
    });
    expect(out[notification]).toContain("export const orderShipped = defineNotification({");
  });

  test("renames an export that is not its word and rewrites named imports and re-exports", () => {
    const fn = `${root}/functions/get-order.function.ts`;
    const { out } = migrate({
      [`${root}/service.ts`]: nameForm,
      [fn]: 'import { defineFunction } from "relkit";\nexport const fetchOrder = defineFunction({ input, output, handler });\nconst other = { fetchOrder };\n',
      "src/routes/orders/route.ts":
        'import { fetchOrder } from "@app/services/orders/functions/get-order.function.js";\n',
      "src/index.ts":
        'export { fetchOrder as load } from "./services/orders/functions/get-order.function.js";\n',
    });
    expect(out[fn]).toContain("export const getOrder = defineFunction(");
    expect(out[fn]).toContain("const other = { fetchOrder: getOrder };");
    expect(out["src/routes/orders/route.ts"]).toContain("import { getOrder as fetchOrder } from");
    expect(out["src/index.ts"]).toContain("export { getOrder as load } from");
  });

  test("in a service with member maps, an ID-less export is already its word: its ID follows it", () => {
    const fn = `${root}/functions/create-order.function.ts`;
    const text =
      'import { defineFunction } from "relkit";\nexport const makeOrder = defineFunction({ input, output });\n';
    const { out, messages } = migrate({ [`${root}/service.ts`]: withMaps, [fn]: text });
    expect(out[fn]).toBe(text);
    expect(messages.filter((message) => message.includes("makeOrder"))).toEqual([]);
  });

  test("route maps export routes, the environment exports env, and the config is left alone", () => {
    const { out } = migrate({
      "src/routes/orders/route.ts":
        'import { defineServiceRoutes } from "relkit";\nexport default defineServiceRoutes(orders, { GET: "getOrder" });\n',
      "src/platform/env.ts":
        'import { defineEnv, env } from "relkit/config";\nexport default defineEnv({ PORT: env.port() });\n',
      "relkit.config.ts":
        'import { defineApp } from "relkit";\nexport default defineApp({ id: "app" });\n',
      "relkit.config.import.ts": 'import env from "./src/platform/env.js";\n',
    });
    expect(out["src/routes/orders/route.ts"]).toContain(
      "export const routes = defineServiceRoutes(",
    );
    expect(out["src/platform/env.ts"]).toBe(
      'import { defineEnv, env as envVar } from "relkit/config";\nexport const env = defineEnv({ PORT: envVar.port() });\n',
    );
    expect(out["relkit.config.ts"]).toContain("export default defineApp(");
    expect(out["relkit.config.import.ts"]).toBe('import { env } from "./src/platform/env.js";\n');
  });

  test("a default-exported service without member maps is listed, not moved", () => {
    const service = `${root}/service.ts`;
    const { out, messages } = migrate({
      [service]: 'import { defineService } from "relkit";\nexport default defineService({});\n',
      [`${root}/cache/prices.cache.ts`]:
        'import { defineCache } from "relkit";\nexport const prices = defineCache({ id: "prices" });\n',
    });
    expect(out[service]).toContain("export default defineService(");
    expect(messages.some((message) => message.startsWith("Exporting this service by name"))).toBe(
      true,
    );
  });

  test("an import holding the word is aliased, and the descriptor takes the word", () => {
    const fn = "src/services/sales/functions/customer-revenue.function.ts";
    const job = `${root}/jobs/export-orders.job.ts`;
    const { out } = migrate({
      [fn]: 'import { defineFunction } from "relkit";\nimport { customerRevenue } from "../helpers/customer-revenue.js";\nexport default defineFunction({ input, output });\n',
      [job]:
        'import { defineJob } from "relkit/jobs";\nimport exportOrders from "../tasks/export-orders.task.js";\nconst exportOrdersJob = defineJob({ name: "exportOrders", id: "orders.export-orders", task: exportOrders });\nexport default exportOrdersJob;\n',
      [`${root}/tasks/export-orders.task.ts`]:
        'import { defineTask } from "relkit";\nexport default defineTask({ id: "orders.export-orders" });\n',
    });
    expect(out[fn]).toBe(
      'import { defineFunction } from "relkit";\nimport { customerRevenue as customerRevenueImport } from "../helpers/customer-revenue.js";\nexport const customerRevenue = defineFunction({ input, output });\n',
    );
    expect(out[job]).toBe(
      'import { defineJob } from "relkit/jobs";\nimport { exportOrders as exportOrdersTask } from "../tasks/export-orders.task.js";\nexport const exportOrders = defineJob({ name: "exportOrders", id: "orders.export-orders", task: exportOrdersTask });\n',
    );
  });

  test("tools made with asTool and graphs from an integration package are descriptors", () => {
    const tool = `${root}/tools/cancel-order.tool.ts`;
    const agent = `${root}/agents/order-review.agent.ts`;
    const { out } = migrate({
      [tool]:
        'import { deleteOrder } from "../functions/delete-order.function.js";\nconst cancelOrder = deleteOrder.asTool({ id: "orders.cancel-order" });\nexport default cancelOrder;\n',
      [agent]:
        'import { defineGraph } from "@relkit/langchain";\nconst orderReview = defineGraph({ state });\nexport default orderReview;\n',
    });
    expect(out[tool]).toContain("export const cancelOrder = deleteOrder.asTool(");
    expect(out[agent]).toContain("export const orderReview = defineGraph(");
  });

  test("a file whose word another binding holds keeps its export, and so do its importers", () => {
    const agent = "src/services/hello/agents/review.agent.ts";
    const test = "tests/unit/review.agent.test.ts";
    const agentText =
      'import { defineGraph, defineGraphNode } from "@relkit/langchain";\nconst review = defineGraphNode({ id: "review" });\nexport default defineGraph({ nodes: [review] });\n';
    const testText =
      'import review from "@app/services/hello/agents/review.agent.js";\ninvoke(review);\n';
    const { out, messages } = migrate({ [agent]: agentText, [test]: testText });
    expect(out[agent]).toBe(agentText);
    expect(out[test]).toBe(testText);
    expect(messages).toContain(
      "review is already declared in this file, so the export stays default.",
    );
  });

  test("a word that is a reserved word keeps the export, and so do its importers", () => {
    const fn = `${root}/functions/delete-order.function.ts`;
    const fnText =
      'import { defineFunction } from "relkit";\nexport default defineFunction({ id: "orders.delete", input, output, handler });\n';
    const service =
      'import { defineService } from "relkit";\nimport deleteOrder from "./functions/delete-order.function.js";\nexport default defineService({ functions: { deleteOrder } });\n';
    const { out, messages } = migrate({ [`${root}/service.ts`]: service, [fn]: fnText });
    expect(out[fn]).toBe(fnText);
    expect(out[`${root}/service.ts`]).toContain(
      'import deleteOrder from "./functions/delete-order.function.js";',
    );
    expect(messages).toContain(
      "Its word delete is a reserved word, so no export can have it. Give it another name with relkit rename, then run relkit migrate again.",
    );
  });
});
