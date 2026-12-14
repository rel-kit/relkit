/**
 * Rule `dependencies-by-name` (design D16): a test that called a map-form function without `clients`
 * ran its child functions inline, so the rule passes an invoker for each child, or lists the call.
 */
import { describe, expect, test } from "bun:test";
import { dependenciesByNameRule } from "../../../src/migration/code-rules/dependencies-by-name.js";
import { testContext } from "./fixture.js";

const orders = "src/services/orders";
const createOrder = `${orders}/functions/create-order.function.ts`;
const unitTest = "tests/unit/orders.function.test.ts";
const base = {
  [`${orders}/service.ts`]: `import { defineService } from "relkit/services";
import { createOrder } from "@app/services/orders/functions/create-order.function.js";
import { priceOrder } from "@app/services/orders/functions/price-order.function.js";
export const orders = defineService({ functions: { createOrder, priceOrder } });
`,
  [`${orders}/functions/price-order.function.ts`]: `import { defineFunction } from "relkit/functions";
export const priceOrder = defineFunction({ input, output, handler: ({ quantity }) => ({ totalCents: quantity * 100 }) });
`,
  [`${orders}/cache/prices.cache.ts`]:
    'import { defineCache } from "relkit/cache";\nexport const prices = defineCache({ id: "orders.prices", key, value });\n',
};

/** Runs the rule over every file and checks that a second run changes nothing. */
function migrate(files: Record<string, string>) {
  const sources = new Map(Object.entries({ ...base, ...files }));
  const context = testContext({ sources });
  const out: Record<string, string> = {};
  const messages: string[] = [];
  for (const [path, text] of sources) {
    const result = dependenciesByNameRule.apply({ path, text }, context);
    out[path] = result.text;
    messages.push(...result.findings.map(({ message }) => message));
  }
  const again = testContext({ sources: new Map(Object.entries(out)) });
  for (const [path, text] of Object.entries(out))
    expect(dependenciesByNameRule.apply({ path, text }, again).text).toBe(text);
  return { out, messages };
}

describe("dependencies-by-name: tests without clients", () => {
  test("the 1.2.0 api test passes the child function it ran inline", () => {
    const { out, messages } = migrate({
      [createOrder]: `import { defineFunction } from "relkit/functions";
import { priceOrder } from "./price-order.function.js";
export const createOrder = defineFunction({
  input,
  output,
  dependencies: { functions: { priceOrder } },
  handler: async (input, context) => context.functions.priceOrder({ quantity: input.quantity }),
});
`,
      [unitTest]: `import { expect, test } from "bun:test";
import { invokeFunction } from "@relkit/testing";
import { orders } from "@app/services/orders/service.js";
test("createOrder invokes pricing", async () => {
  await invokeFunction(orders.createOrder, { orderId: "order-1", sku: "book", quantity: 3 });
});
`,
    });
    expect(out[createOrder]).toContain('dependencies: { functions: ["orders.priceOrder"] }');
    expect(out[unitTest]).toContain(
      'import { invokeFunction, type FunctionInput } from "@relkit/testing";',
    );
    expect(out[unitTest]).toContain(
      'import { priceOrder } from "../../src/services/orders/functions/price-order.function.js";',
    );
    expect(out[unitTest]).toContain(
      "{ clients: { functions: { orders: { priceOrder: (input: FunctionInput<typeof priceOrder>) => invokeFunction(priceOrder, input) } } } }",
    );
    expect(messages).toContain(
      "Passed functions.orders.priceOrder in `clients`; the map form ran it inline.",
    );
  });

  test("a call whose function has other dependencies is listed with the client it needs", () => {
    const { out, messages } = migrate({
      [createOrder]: `import { defineFunction } from "relkit/functions";
import { priceOrder } from "./price-order.function.js";
import { prices } from "../cache/prices.cache.js";
export const createOrder = defineFunction({
  dependencies: { functions: { priceOrder }, cache: { prices } },
  handler: async (input, context) => context.functions.priceOrder(await context.cache.prices.get("a")),
});
`,
      [unitTest]: `import { invokeFunction } from "@relkit/testing";
import { createOrder } from "../../src/services/orders/functions/create-order.function.js";
await invokeFunction(createOrder, {});
`,
    });
    expect(out[unitTest]).toContain("await invokeFunction(createOrder, {});");
    expect(messages).toContain(
      "Pass functions.orders.priceOrder in this call's `clients`: the function has other dependencies, so the rule leaves the call to you.",
    );
  });
});
