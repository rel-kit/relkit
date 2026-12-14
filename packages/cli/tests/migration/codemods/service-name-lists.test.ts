/**
 * Rule `service-name-lists`: a service with member maps moves to the name form as a whole (design
 * D7). Maps become lists, a function keyed differently from its file keeps its key as `id`, a durable
 * descriptor keeps its stored ID, handle paths follow the word, and a service whose members are read
 * elsewhere keeps its maps.
 */
import { describe, expect, test } from "bun:test";
import { serviceNameListsRule } from "../../../src/migration/code-rules/service-name-lists.js";
import { testContext } from "./fixture.js";

const root = "src/services/orders";
const service = `import { defineService } from "relkit";
import { createOrder } from "./functions/create-order.function.js";
import { quote } from "./functions/price-order.function.js";
import { orderCreated } from "./events/order-created.event.js";
import { exportOrders } from "./tasks/export-orders.task.js";
export const orders = defineService({
  functions: { createOrder, quote },
  events: { orderCreated },
  tasks: { exportOrdersTask: exportOrders },
});
`;
const files = {
  [`${root}/service.ts`]: service,
  [`${root}/functions/create-order.function.ts`]:
    'import { defineFunction } from "relkit";\nexport const createOrder = defineFunction({ input, output, handler });\n',
  [`${root}/functions/price-order.function.ts`]:
    'import { defineFunction } from "relkit";\nexport const quote = defineFunction({ input, output, handler });\n',
  [`${root}/events/order-created.event.ts`]:
    'import { defineEvent } from "relkit";\nexport const orderCreated = defineEvent({ version: 1, input });\n',
  [`${root}/tasks/export-orders.task.ts`]:
    'import { defineTask } from "relkit";\nexport const exportOrders = defineTask({ id: "orders.export-orders", version: "1", input, output, handler });\n',
  "src/scripts/nightly.ts":
    'import { getRelkit } from "relkit";\nconst relkit = getRelkit();\nawait relkit.tasks.orders.exportOrdersTask.trigger({});\nawait relkit.functions.orders.quote({});\nawait relkit.tasks.orders[name].trigger({});\n',
};

/** Runs the rule over every file and checks that a second run changes nothing. */
function migrate(input: Record<string, string>) {
  const sources = new Map(Object.entries(input));
  const context = testContext({ sources });
  const out: Record<string, string> = {};
  const messages: string[] = [];
  for (const [path, text] of sources) {
    const result = serviceNameListsRule.apply({ path, text }, context);
    out[path] = result.text;
    messages.push(...result.findings.map(({ message }) => message));
  }
  const again = testContext({ sources: new Map(Object.entries(out)) });
  for (const [path, text] of Object.entries(out))
    expect(serviceNameListsRule.apply({ path, text }, again).text).toBe(text);
  return { out, messages };
}

describe("service-name-lists", () => {
  test("turns the maps into lists and drops the imports only the maps used", () => {
    const { out, messages } = migrate(files);
    expect(out[`${root}/service.ts`]).toBe(`import { defineService } from "relkit";
export const orders = defineService({
  functions: ["orders.createOrder", "orders.quote"],
  events: ["orders.orderCreated"],
  tasks: ["orders.exportOrders"],
});
`);
    expect(messages).toContain(
      "Listed the members by name. These stored IDs change in spelling: orders.create-order becomes orders.createOrder.",
    );
  });

  test("writes the key of a function keyed apart from its file, and a durable stored ID", () => {
    const { out } = migrate(files);
    expect(out[`${root}/functions/price-order.function.ts`]).toContain(
      'defineFunction({ id: "quote", input, output, handler })',
    );
    expect(out[`${root}/functions/create-order.function.ts`]).toBe(
      files[`${root}/functions/create-order.function.ts`],
    );
    expect(out[`${root}/events/order-created.event.ts`]).toContain(
      'defineEvent({ id: "orders.order-created", version: 1, input })',
    );
  });

  test("rewrites handle paths keyed apart from the word and lists computed ones", () => {
    const { out, messages } = migrate(files);
    expect(out["src/scripts/nightly.ts"]).toContain("relkit.tasks.orders.exportOrders.trigger");
    expect(out["src/scripts/nightly.ts"]).toContain("relkit.functions.orders.quote(");
    expect(messages).toContain(
      "This tasks path is computed, so relkit migrate cannot rewrite it. A list service's paths use the word of each name.",
    );
  });

  test("a service whose member a route reads keeps its maps", () => {
    const { out, messages } = migrate({
      ...files,
      "src/routes/orders/route.ts":
        'import { defineRoute } from "relkit";\nimport { orders } from "../../services/orders/service.js";\nexport const POST = defineRoute({ target: orders.createOrder });\n',
    });
    expect(out[`${root}/service.ts`]).toBe(service);
    expect(out[`${root}/events/order-created.event.ts`]).toBe(
      files[`${root}/events/order-created.event.ts`],
    );
    expect(messages[0]).toStartWith(
      "The member maps stay. src/routes/orders/route.ts reads its member createOrder.",
    );
  });

  test("a one-word durable id keeps the maps, since the name form would prefix the service", () => {
    const { out, messages } = migrate({
      ...files,
      [`${root}/cache/rates.cache.ts`]:
        'import { defineCache } from "relkit";\nexport const rates = defineCache({ id: "rates", key, value });\n',
    });
    expect(out[`${root}/service.ts`]).toBe(service);
    expect(messages.join("\n")).toContain('declares the one-word id "rates"');
  });

  test("a tool exported under another word keeps its stored ID as id", () => {
    const { out } = migrate({
      ...files,
      [`${root}/tools/look-up.tool.ts`]:
        'import { defineTool } from "relkit";\nexport const findOrder = defineTool({ description, input, handler });\n',
    });
    expect(out[`${root}/tools/look-up.tool.ts`]).toContain('id: "orders.find-order"');
  });

  test("a LangChain graph without id keeps its stored ID as id", () => {
    const { out } = migrate({
      ...files,
      [`${root}/agents/order-review.agent.ts`]:
        'import { defineGraph } from "@relkit/langchain";\nexport const orderReview = defineGraph({ state, nodes, edges });\n',
    });
    expect(out[`${root}/agents/order-review.agent.ts`]).toContain('id: "orders.order-review"');
  });
});
